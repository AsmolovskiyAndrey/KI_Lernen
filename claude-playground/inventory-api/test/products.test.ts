import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import type { Db } from "../src/db/client.ts";
import { stockMovements } from "../src/db/schema.ts";
import { createWorker } from "../src/workers/worker-accounts.ts";
import { createAnna, loginAs, loginAsAnna } from "./helpers/auth.ts";
import { closeTestDb, createTestDb } from "./helpers/test-db.ts";

describe("products", () => {
  let db: Db;
  let cookie: string;

  beforeEach(async () => {
    db = createTestDb();
    await createAnna(db);
    cookie = await loginAsAnna(db);
  });

  afterEach(() => {
    closeTestDb(db);
  });

  function app() {
    return request(createApp(db, { cookieSecure: true }));
  }

  function postProduct(body: unknown) {
    return app()
      .post("/products")
      .set("Cookie", cookie)
      .send(body as object);
  }

  function getProduct(productId: number | string) {
    return app().get(`/products/${productId}`).set("Cookie", cookie);
  }

  function getProducts() {
    return app().get("/products").set("Cookie", cookie);
  }

  /** Creates the test product Rope, counted in `m`. */
  function postRope() {
    return postProduct({ name: "Rope", sku: "R-1", unit: "m" });
  }

  function postReceipt(productId: number | string, body: unknown) {
    return app()
      .post(`/products/${productId}/receipts`)
      .set("Cookie", cookie)
      .send(body as object);
  }

  describe("without a session", () => {
    it.each([
      ["POST", "/products"],
      ["GET", "/products"],
      ["GET", "/products/1"],
      ["GET", "/products/abc"],
      ["POST", "/products/1/receipts"],
    ] as const)("%s %s returns 401", async (method, path) => {
      const req = method === "POST" ? app().post(path) : app().get(path);

      const res = await req.send({ name: "Rope", sku: "R-1", unit: "m" });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Unauthorized" });
    });

    it("creates no product", async () => {
      await app()
        .post("/products")
        .send({ name: "Rope", sku: "R-1", unit: "m" });

      const list = await getProducts();

      expect(list.body).toEqual([]);
    });
  });

  describe("POST /products", () => {
    it("creates a product with a stock level of 0", async () => {
      const res = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
        stockLevel: 0,
      });
    });

    it("trims the name and the SKU", async () => {
      const res = await postProduct({
        name: "  Basmati rice \t",
        sku: "\n RICE-01  ",
        unit: "kg",
      });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ name: "Basmati rice", sku: "RICE-01" });
    });

    it("accepts a name of 200 and a SKU of 64 characters", async () => {
      const name = "n".repeat(199) + "😀";
      const sku = "S".repeat(63) + "Ä";

      const res = await postProduct({ name, sku, unit: "pcs" });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ name, sku });
    });

    it.each([
      [
        "an empty name",
        { name: "", sku: "R-1" },
        "Name must have 1 to 200 characters",
      ],
      [
        "a name of only spaces",
        { name: "   ", sku: "R-1" },
        "Name must have 1 to 200 characters",
      ],
      [
        "a name of 201 characters",
        { name: "n".repeat(201), sku: "R-1" },
        "Name must have 1 to 200 characters",
      ],
      [
        "an empty SKU",
        { name: "Rope", sku: "" },
        "SKU must have 1 to 64 characters",
      ],
      [
        "a SKU of only spaces",
        { name: "Rope", sku: " \t " },
        "SKU must have 1 to 64 characters",
      ],
      [
        "a SKU of 65 characters",
        { name: "Rope", sku: "S".repeat(65) },
        "SKU must have 1 to 64 characters",
      ],
      [
        "a SKU with a tab inside",
        { name: "Rope", sku: "R\t1" },
        "SKU must not contain control characters",
      ],
      [
        "a SKU with a NUL character",
        { name: "Rope", sku: "R\u00001" },
        "SKU must not contain control characters",
      ],
      [
        "a SKU with DEL",
        { name: "Rope", sku: "R\u007f1" },
        "SKU must not contain control characters",
      ],
      [
        "a SKU with a C1 control character",
        { name: "Rope", sku: "R\u00851" },
        "SKU must not contain control characters",
      ],
    ])("returns 400 for %s", async (_, fields, error) => {
      const res = await postProduct({ ...fields, unit: "m" });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error });
    });

    it.each([
      ["the same letter case", "RICE-01"],
      ["another letter case", "rice-01"],
      ["surrounding spaces", "  Rice-01 "],
    ])("returns 409 for a SKU that is already used, in %s", async (_, sku) => {
      await postProduct({ name: "Basmati rice", sku: "RICE-01", unit: "kg" });

      const res = await postProduct({ name: "Other rice", sku, unit: "kg" });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: "A product with this SKU already exists",
      });
    });

    it.each([
      ["a non-ASCII letter in another letter case", "Ä-1", "ä-1"],
      ["a Cyrillic letter in another letter case", "Ж-1", "ж-1"],
      ["a decomposed form of the same letter", "Ä-1", "ä-1"],
    ])("returns 409 for %s", async (_, first, second) => {
      await postProduct({ name: "First", sku: first, unit: "pcs" });

      const res = await postProduct({
        name: "Second",
        sku: second,
        unit: "pcs",
      });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: "A product with this SKU already exists",
      });
    });

    it("keeps the SKU in the letter case as typed", async () => {
      const created = await postProduct({
        name: "Rope",
        sku: "Rope-Blue-10m",
        unit: "m",
      });

      const res = await getProduct(created.body.id);

      expect(res.body.sku).toBe("Rope-Blue-10m");
    });

    it.each(["pcs", "kg", "l", "m"])("accepts the unit %s", async (unit) => {
      const res = await postProduct({ name: "Rope", sku: "R-1", unit });

      expect(res.status).toBe(201);
      expect(res.body.unit).toBe(unit);
    });

    it.each([
      ["an unknown unit", "box"],
      ["a unit in another letter case", "KG"],
      ["a unit with spaces", " kg"],
      ["an empty unit", ""],
      ["a unit that is not a string", 1],
    ])("returns 400 for %s", async (_, unit) => {
      const res = await postProduct({ name: "Rope", sku: "R-1", unit });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Unit must be one of pcs, kg, l, m",
      });
    });

    it.each([
      ["an array", [{ name: "Rope", sku: "R-1", unit: "m" }]],
      ["a string", "Rope"],
      ["null", null],
      ["no name", { sku: "R-1", unit: "m" }],
      ["no SKU", { name: "Rope", unit: "m" }],
      ["no unit", { name: "Rope", sku: "R-1" }],
      ["a name that is not a string", { name: 5, sku: "R-1", unit: "m" }],
      ["a SKU that is not a string", { name: "Rope", sku: 5, unit: "m" }],
      ["an unknown field", { name: "Rope", sku: "R-1", unit: "m", id: 7 }],
      [
        "a stockLevel field",
        { name: "Rope", sku: "R-1", unit: "m", stockLevel: 5 },
      ],
    ])("returns 400 for a body with %s", async (_, body) => {
      const res = await app()
        .post("/products")
        .set("Cookie", cookie)
        .set("Content-Type", "application/json")
        .send(JSON.stringify(body));

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it("returns 400 without a body", async () => {
      const res = await app().post("/products").set("Cookie", cookie);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it("creates nothing for an invalid body", async () => {
      await postProduct({ name: "Rope", sku: "R-1", unit: "box" });

      const list = await getProducts();

      expect(list.body).toEqual([]);
    });
  });

  describe("GET /products", () => {
    it("returns an empty list when there are no products", async () => {
      const res = await getProducts();

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it("returns all products sorted by SKU without regard to letter case, each with its stock level", async () => {
      await postProduct({ name: "Water", sku: "W-10", unit: "l" });
      await postProduct({ name: "Bolts", sku: "b-20", unit: "pcs" });
      await postProduct({ name: "Apples", sku: "A-30", unit: "kg" });

      const res = await getProducts();

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        {
          id: expect.any(Number),
          name: "Apples",
          sku: "A-30",
          unit: "kg",
          stockLevel: 0,
        },
        {
          id: expect.any(Number),
          name: "Bolts",
          sku: "b-20",
          unit: "pcs",
          stockLevel: 0,
        },
        {
          id: expect.any(Number),
          name: "Water",
          sku: "W-10",
          unit: "l",
          stockLevel: 0,
        },
      ]);
    });

    it("ignores the letter case of non-ASCII letters when it sorts", async () => {
      await postProduct({ name: "Upper", sku: "É-1", unit: "pcs" });
      await postProduct({ name: "Lower", sku: "é-0", unit: "pcs" });

      const res = await getProducts();

      expect(res.body.map((p: { sku: string }) => p.sku)).toEqual([
        "é-0",
        "É-1",
      ]);
    });
  });

  describe("POST /products/:id/receipts", () => {
    it("records a receipt by the signed-in worker at the server time", async () => {
      const product = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });
      const before = Date.now();

      const res = await postReceipt(product.body.id, {
        quantity: 2.5,
        note: "Invoice 4711",
      });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        productId: product.body.id,
        type: "receipt",
        quantity: 2.5,
        note: "Invoice 4711",
        recordedAt: expect.any(String),
        recordedBy: { id: expect.any(Number), name: "Anna Schmidt" },
      });
      const recordedAt = Date.parse(res.body.recordedAt);
      expect(new Date(recordedAt).toISOString()).toBe(res.body.recordedAt);
      expect(recordedAt).toBeGreaterThanOrEqual(before);
      expect(recordedAt).toBeLessThanOrEqual(Date.now());
    });

    it("raises the stock level in GET /products/:id and GET /products", async () => {
      const rice = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });
      await postProduct({ name: "Bolts", sku: "B-20", unit: "pcs" });

      await postReceipt(rice.body.id, { quantity: 2.5 });
      await postReceipt(rice.body.id, { quantity: 10 });

      const one = await getProduct(rice.body.id);
      const list = await getProducts();

      expect(one.body.stockLevel).toBe(12.5);
      expect(
        list.body.map((p: { sku: string; stockLevel: number }) => [
          p.sku,
          p.stockLevel,
        ]),
      ).toEqual([
        ["B-20", 0],
        ["RICE-01", 12.5],
      ]);
    });

    it("sums three receipts of 0.1 kg to exactly 0.3", async () => {
      const rice = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });

      for (let i = 0; i < 3; i++) {
        await postReceipt(rice.body.id, { quantity: 0.1 });
      }

      const res = await getProduct(rice.body.id);
      expect(res.body.stockLevel).toBe(0.3);
    });

    it("stores quantities as integers in thousandths", async () => {
      const rice = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });

      await postReceipt(rice.body.id, { quantity: 2.5 });
      await postReceipt(rice.body.id, { quantity: 0.001 });
      await postReceipt(rice.body.id, { quantity: 1_000_000_000 });

      const stored = db
        .select({ quantity: stockMovements.quantity })
        .from(stockMovements)
        .orderBy(stockMovements.id)
        .all();
      expect(stored).toEqual([
        { quantity: 2500 },
        { quantity: 1 },
        { quantity: 1_000_000_000_000 },
      ]);
    });

    it("records the worker of the session, not another worker", async () => {
      const rice = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });
      const ben = await createWorker(db, {
        email: "ben@example.com",
        name: "Ben Meyer",
        password: "another long password",
      });
      const benCookie = await loginAs(
        db,
        "ben@example.com",
        "another long password",
      );

      const res = await app()
        .post(`/products/${rice.body.id}/receipts`)
        .set("Cookie", benCookie)
        .send({ quantity: 1 });

      expect(res.status).toBe(201);
      expect(res.body.recordedBy).toEqual({ id: ben.id, name: "Ben Meyer" });
    });

    describe("quantity", () => {
      let rope: number;

      beforeEach(async () => {
        const res = await postRope();
        rope = res.body.id;
      });

      it.each([0.001, 0.5, 1.25, 7, 1_000_000_000])(
        "accepts %s",
        async (quantity) => {
          const res = await postReceipt(rope, { quantity });

          expect(res.status).toBe(201);
          expect(res.body.quantity).toBe(quantity);
        },
      );

      it.each([
        ["0", 0, "Quantity must be greater than 0 and at most 1000000000"],
        [
          "a negative",
          -1,
          "Quantity must be greater than 0 and at most 1000000000",
        ],
        [
          "over 1 000 000 000",
          1_000_000_000.001,
          "Quantity must be greater than 0 and at most 1000000000",
        ],
        [
          "4 decimal places",
          1.0005,
          "Quantity must have at most 3 decimal places",
        ],
        ["0.0001", 0.0001, "Quantity must have at most 3 decimal places"],
        ["a string", "5", "Quantity must be a number"],
        ["null", null, "Quantity must be a number"],
      ])(
        "returns 400 for %s and records nothing",
        async (_, quantity, error) => {
          const res = await postReceipt(rope, { quantity });

          expect(res.status).toBe(400);
          expect(res.body).toEqual({ error });
          const product = await getProduct(rope);
          expect(product.body.stockLevel).toBe(0);
        },
      );

      it("returns 400 for a quantity over 1 000 000 000 sent as JSON text", async () => {
        const res = await app()
          .post(`/products/${rope}/receipts`)
          .set("Cookie", cookie)
          .set("Content-Type", "application/json")
          .send('{"quantity":1e10}');

        expect(res.status).toBe(400);
      });
    });

    describe("quantity for a product in pcs", () => {
      let bolts: number;

      beforeEach(async () => {
        const res = await postProduct({
          name: "Bolts",
          sku: "B-1",
          unit: "pcs",
        });
        bolts = res.body.id;
      });

      it("accepts a whole number", async () => {
        const res = await postReceipt(bolts, { quantity: 3 });

        expect(res.status).toBe(201);
        expect(res.body.quantity).toBe(3);
      });

      it.each([2.5, 0.001])("returns 400 for %s", async (quantity) => {
        const res = await postReceipt(bolts, { quantity });

        expect(res.status).toBe(400);
        expect(res.body).toEqual({
          error: "Quantity must be a whole number for a product in pcs",
        });
      });
    });

    describe("note", () => {
      let rope: number;

      beforeEach(async () => {
        const res = await postRope();
        rope = res.body.id;
      });

      it("trims the note", async () => {
        const res = await postReceipt(rope, {
          quantity: 1,
          note: "  Invoice 4711 \n",
        });

        expect(res.body.note).toBe("Invoice 4711");
      });

      it("accepts a note of 500 characters", async () => {
        const note = "n".repeat(499) + "😀";

        const res = await postReceipt(rope, { quantity: 1, note });

        expect(res.status).toBe(201);
        expect(res.body.note).toBe(note);
      });

      it.each([
        ["a missing note", {}],
        ["an empty note", { note: "" }],
        ["a note of only spaces", { note: "  \t " }],
        ["a null note", { note: null }],
      ])("returns null for %s", async (_, fields) => {
        const res = await postReceipt(rope, { quantity: 1, ...fields });

        expect(res.status).toBe(201);
        expect(res.body.note).toBeNull();
      });

      it.each([
        [
          "501 characters",
          "n".repeat(501),
          "Note must have at most 500 characters",
        ],
        ["a number", 5, "Note must be a string"],
      ])("returns 400 for a note of %s", async (_, note, error) => {
        const res = await postReceipt(rope, { quantity: 1, note });

        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error });
      });
    });

    it.each([
      ["a date", { quantity: 1, recordedAt: "2020-01-01T00:00:00.000Z" }],
      ["a type", { quantity: 1, type: "write-off" }],
      ["a worker", { quantity: 1, recordedBy: 2 }],
      ["no quantity", { note: "Invoice 4711" }],
      ["an array", [{ quantity: 1 }]],
      ["null", null],
    ])("returns 400 for a body with %s", async (_, body) => {
      const rope = await postRope();

      const res = await app()
        .post(`/products/${rope.body.id}/receipts`)
        .set("Cookie", cookie)
        .set("Content-Type", "application/json")
        .send(JSON.stringify(body));

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: expect.any(String) });
    });

    it("names the unknown field", async () => {
      const rope = await postRope();

      const res = await postReceipt(rope.body.id, {
        quantity: 1,
        recordedAt: "2020-01-01T00:00:00.000Z",
      });

      expect(res.body).toEqual({ error: "Unknown field: recordedAt" });
    });

    it("returns 404 for an unknown product", async () => {
      const res = await postReceipt(999, { quantity: 1 });

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Product not found" });
    });

    it("returns 400 for an invalid product id", async () => {
      const res = await postReceipt("abc", { quantity: 1 });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Product id must be a positive integer",
      });
    });
  });

  describe("POST /products/:id/write-offs", () => {
    function postWriteOff(productId: number | string, body: unknown) {
      return app()
        .post(`/products/${productId}/write-offs`)
        .set("Cookie", cookie)
        .send(body as object);
    }

    /** Creates Basmati rice, counted in `kg`, and returns its id. */
    async function postRice(): Promise<number> {
      const res = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });
      return res.body.id;
    }

    it("records a write-off by the signed-in worker at the server time", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 10 });
      const before = Date.now();

      const res = await postWriteOff(rice, {
        quantity: 2.5,
        note: "Sale 0815",
      });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: expect.any(Number),
        productId: rice,
        type: "write-off",
        quantity: 2.5,
        note: "Sale 0815",
        recordedAt: expect.any(String),
        recordedBy: { id: expect.any(Number), name: "Anna Schmidt" },
      });
      const recordedAt = Date.parse(res.body.recordedAt);
      expect(new Date(recordedAt).toISOString()).toBe(res.body.recordedAt);
      expect(recordedAt).toBeGreaterThanOrEqual(before);
      expect(recordedAt).toBeLessThanOrEqual(Date.now());
    });

    it("lowers the stock level in GET /products/:id and GET /products", async () => {
      const rice = await postRice();
      await postProduct({ name: "Bolts", sku: "B-20", unit: "pcs" });
      await postReceipt(rice, { quantity: 10 });
      await postReceipt(rice, { quantity: 2.5 });

      await postWriteOff(rice, { quantity: 3 });
      await postWriteOff(rice, { quantity: 0.25 });

      const one = await getProduct(rice);
      const list = await getProducts();

      expect(one.body.stockLevel).toBe(9.25);
      expect(
        list.body.map((p: { sku: string; stockLevel: number }) => [
          p.sku,
          p.stockLevel,
        ]),
      ).toEqual([
        ["B-20", 0],
        ["RICE-01", 9.25],
      ]);
    });

    it("writes off exactly the stock level and leaves 0", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 2.5 });

      const res = await postWriteOff(rice, { quantity: 2.5 });

      expect(res.status).toBe(201);
      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(0);
    });

    it("returns 409 with the stock level for more than the stock level and records nothing", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 2.5 });

      const res = await postWriteOff(rice, { quantity: 2.501 });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: "Insufficient stock",
        stockLevel: 2.5,
      });
      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(2.5);
    });

    it("returns 409 with a stock level of 0 for a product without receipts", async () => {
      const rice = await postRice();

      const res = await postWriteOff(rice, { quantity: 0.001 });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: "Insufficient stock", stockLevel: 0 });
    });

    it("writes off 0.1 kg ten times from 1 kg and refuses the eleventh", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 1 });

      for (let i = 0; i < 10; i++) {
        const res = await postWriteOff(rice, { quantity: 0.1 });
        expect(res.status).toBe(201);
      }
      const eleventh = await postWriteOff(rice, { quantity: 0.1 });

      expect(eleventh.status).toBe(409);
      expect(eleventh.body).toEqual({
        error: "Insufficient stock",
        stockLevel: 0,
      });
    });

    it("lets only one of two simultaneous write-offs of the whole stock level succeed", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 1 });

      const results = await Promise.all([
        postWriteOff(rice, { quantity: 1 }),
        postWriteOff(rice, { quantity: 1 }),
      ]);

      expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(0);
    });

    it.each([
      [
        "a quantity of 0",
        { quantity: 0 },
        "Quantity must be greater than 0 and at most 1000000000",
      ],
      [
        "a quantity with 4 decimal places",
        { quantity: 1.0005 },
        "Quantity must have at most 3 decimal places",
      ],
      [
        "a quantity as a string",
        { quantity: "5" },
        "Quantity must be a number",
      ],
      ["no quantity", { note: "Sale 0815" }, "Quantity must be a number"],
      [
        "a note of 501 characters",
        { quantity: 1, note: "n".repeat(501) },
        "Note must have at most 500 characters",
      ],
      ["a note as a number", { quantity: 1, note: 5 }, "Note must be a string"],
      [
        "an unknown field",
        { quantity: 1, type: "receipt" },
        "Unknown field: type",
      ],
    ])("returns 400 for %s and records nothing", async (_, body, error) => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 10 });

      const res = await postWriteOff(rice, body);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error });
      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(10);
    });

    it("returns 400 for a fractional quantity of a product in pcs", async () => {
      const bolts = await postProduct({
        name: "Bolts",
        sku: "B-1",
        unit: "pcs",
      });
      await postReceipt(bolts.body.id, { quantity: 10 });

      const res = await postWriteOff(bolts.body.id, { quantity: 2.5 });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Quantity must be a whole number for a product in pcs",
      });
    });

    it("trims the note and stores an empty note as null", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 10 });

      const trimmed = await postWriteOff(rice, {
        quantity: 1,
        note: "  Sale 0815 \n",
      });
      const empty = await postWriteOff(rice, { quantity: 1, note: "  " });

      expect(trimmed.body.note).toBe("Sale 0815");
      expect(empty.body.note).toBeNull();
    });

    it("returns 404 for an unknown product", async () => {
      const res = await postWriteOff(999, { quantity: 1 });

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Product not found" });
    });

    it("returns 400 for an invalid product id", async () => {
      const res = await postWriteOff("abc", { quantity: 1 });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        error: "Product id must be a positive integer",
      });
    });

    it("returns 401 without a session and records nothing", async () => {
      const rice = await postRice();
      await postReceipt(rice, { quantity: 10 });

      const res = await app()
        .post(`/products/${rice}/write-offs`)
        .send({ quantity: 1 });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Unauthorized" });
      const product = await getProduct(rice);
      expect(product.body.stockLevel).toBe(10);
    });
  });

  describe("GET /products/:id", () => {
    it("returns the product with its stock level", async () => {
      const created = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });

      const res = await getProduct(created.body.id);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: created.body.id,
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
        stockLevel: 0,
      });
    });

    it.each(["999", "9007199254740993"])(
      "returns 404 for the unknown id %s",
      async (id) => {
        const res = await getProduct(id);

        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: "Product not found" });
      },
    );

    it.each(["0", "-1", "1.5", "abc", "1e3", "01", "%201", "0x10"])(
      "returns 400 for the id %s",
      async (id) => {
        const res = await getProduct(id);

        expect(res.status).toBe(400);
        expect(res.body).toEqual({
          error: "Product id must be a positive integer",
        });
      },
    );
  });
});
