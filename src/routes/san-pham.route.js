const express = require("express");
const router = express.Router();
const sanPhamController = require("../controllers/san-pham.controller");

// [GET] /thuc-don hoặc /san-pham -> Danh sách món ăn có phân trang, tìm kiếm & lọc
router.get("/", sanPhamController.renderThucDon);

// [GET] /san-pham/api/ton-kho?ids=id1,id2 -> API đồng bộ tồn kho giỏ hàng
router.get("/api/ton-kho", sanPhamController.layTonKhoApi);

// [GET] /san-pham/:slug -> Chi tiết món ăn theo slug
router.get("/:slug", sanPhamController.renderChiTiet);

module.exports = router;
