// Router Tài liệu Swagger OpenAPI 3.0.3 (/api-docs) & API Xác thực JWT (/api/v1/auth)
const express = require("express");
const swaggerController = require("../controllers/swagger.controller");

const swaggerRouter = express.Router();
swaggerRouter.get("/openapi.json", swaggerController.layOpenApiJson);
swaggerRouter.get("/", swaggerController.renderSwaggerUi);

const authApiRouter = express.Router();
authApiRouter.post("/dang-nhap", swaggerController.dangNhapApi);
authApiRouter.get("/toi", swaggerController.layThongTinToi);
authApiRouter.post("/dang-xuat", swaggerController.dangXuatApi);

module.exports = {
  swaggerRouter,
  authApiRouter,
};
