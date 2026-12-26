import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import type { Db } from "../src/db/client.ts";
import { createAnna, loginAsAnna } from "./helpers/auth.ts";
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

  describe("without a session", () => {
    it.each([
      ["POST", "/products"],
      ["GET", "/products"],
      ["GET", "/products/1"],
      ["GET", "/products/abc"],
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

      const list = await app().get("/products").set("Cookie", cookie);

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

      const res = await app()
        .get(`/products/${created.body.id}`)
        .set("Cookie", cookie);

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

      const list = await app().get("/products").set("Cookie", cookie);

      expect(list.body).toEqual([]);
    });
  });

  describe("GET /products", () => {
    it("returns an empty list when there are no products", async () => {
      const res = await app().get("/products").set("Cookie", cookie);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it("returns all products sorted by SKU without regard to letter case, each with its stock level", async () => {
      await postProduct({ name: "Water", sku: "W-10", unit: "l" });
      await postProduct({ name: "Bolts", sku: "b-20", unit: "pcs" });
      await postProduct({ name: "Apples", sku: "A-30", unit: "kg" });

      const res = await app().get("/products").set("Cookie", cookie);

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

      const res = await app().get("/products").set("Cookie", cookie);

      expect(res.body.map((p: { sku: string }) => p.sku)).toEqual([
        "é-0",
        "É-1",
      ]);
    });
  });

  describe("GET /products/:id", () => {
    it("returns the product with its stock level", async () => {
      const created = await postProduct({
        name: "Basmati rice",
        sku: "RICE-01",
        unit: "kg",
      });

      const res = await app()
        .get(`/products/${created.body.id}`)
        .set("Cookie", cookie);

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
        const res = await app().get(`/products/${id}`).set("Cookie", cookie);

        expect(res.status).toBe(404);
        expect(res.body).toEqual({ error: "Product not found" });
      },
    );

    it.each(["0", "-1", "1.5", "abc", "1e3", "01", "%201", "0x10"])(
      "returns 400 for the id %s",
      async (id) => {
        const res = await app().get(`/products/${id}`).set("Cookie", cookie);

        expect(res.status).toBe(400);
        expect(res.body).toEqual({
          error: "Product id must be a positive integer",
        });
      },
    );
  });
});
