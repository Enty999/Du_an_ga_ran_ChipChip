/**
 * Router SSR Trang Tổng quan / Báo cáo Thống kê (`/admin`)
 */
const express = require("express");
const router = express.Router();
const tongQuanController = require("../../controllers/admin/tong-quan.controller");

// [GET] /admin - Trang Dashboard chính (KPI + Biểu đồ doanh thu & cơ cấu đơn)
router.get("/", tongQuanController.index);

module.exports = router;
