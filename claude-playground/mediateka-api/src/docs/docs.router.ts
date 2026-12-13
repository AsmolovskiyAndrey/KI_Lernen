import { fileURLToPath } from "node:url";
import { Router } from "express";
import swaggerUi from "swagger-ui-express";

const OPENAPI_URL = "/openapi.yaml";
const openApiPath = fileURLToPath(
  new URL("../../docs/openapi.yaml", import.meta.url),
);

// Open without a session in every environment (specs/api-docs.md).
export const docsRouter = Router();

docsRouter.get(OPENAPI_URL, (_req, res) => {
  res.type("application/yaml").sendFile(openApiPath);
});

docsRouter.use(
  "/docs",
  swaggerUi.serve,
  swaggerUi.setup(undefined, {
    swaggerUrl: OPENAPI_URL,
    customSiteTitle: "mediateka-api docs",
    // The default validator badge loads from validator.swagger.io; the page
    // must load nothing from other hosts.
    swaggerOptions: { validatorUrl: null },
  }),
);
