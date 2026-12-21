// Service Sản Phẩm: Xử lý toàn bộ nghiệp vụ món ăn / gà rán ChipChip
const SanPham = require("../models/san-pham.model");
const DonHang = require("../models/don-hang.model");
const { taoSlug } = require("../utils/dinh-dang.util");
const { phatThongBaoAdmin } = require("../config/socket.config");

/**
 * Chuẩn hóa danh sách biến thể khẩu phần / kích cỡ (hỗ trợ cả JSON string từ Form SSR và Array từ API)
 */
const chuanHoaBienTheKhauPhan = (duLieu) => {
  if (duLieu === undefined || duLieu === null || duLieu === "") return [];
  let mang = duLieu;
  if (typeof duLieu === "string") {
    try {
      mang = JSON.parse(duLieu);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(mang)) return [];
  return mang
    .map((item) => ({
      ten: String(item?.ten || "").trim(),
      gia: Math.max(0, Number(item?.gia) || 0),
    }))
    .filter((item) => item.ten.length > 0);
};

/**
 * Chuẩn hóa danh sách tùy chọn thêm (độ cay, mức đá/đường, sốt chấm...)
 */
const chuanHoaTuyChonThem = (duLieu) => {
  if (duLieu === undefined || duLieu === null || duLieu === "") return [];
  let mang = duLieu;
  if (typeof duLieu === "string") {
    const trimmed = duLieu.trim();
    if (trimmed.startsWith("[")) {
      try {
        mang = JSON.parse(trimmed);
      } catch {
        mang = trimmed.split(",");
      }
    } else {
      mang = trimmed.split(",");
    }
  }
  if (!Array.isArray(mang)) return [];
  const tapHop = new Set();
  const ketQua = [];
  for (const item of mang) {
    const sach = String(item || "").trim();
    if (sach && !tapHop.has(sach.toLowerCase())) {
      tapHop.add(sach.toLowerCase());
      ketQua.push(sach);
    }
  }
  return ketQua;
};

class SanPhamService {
  /**
   * Lấy danh sách sản phẩm có bộ lọc, tìm kiếm, phân trang và thống kê nhanh
   */
  async layDanhSach({
    tuKhoa = "",
    maDanhMuc = "",
    trangThai = "",
    noiBat,
    banChay,
    trang = 1,
    gioiHan = 10,
    sapXep = { createdAt: -1 },
  } = {}) {
    const dieuKien = {};

    // Tìm kiếm theo tên món, tên tiếng Anh hoặc khẩu phần (escape ký tự regex đặc biệt để không lỗi 500 khi gõ +, (, [...)
    if (tuKhoa && tuKhoa.trim() !== "") {
      const reg = new RegExp(tuKhoa.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      dieuKien.$or = [{ tenSanPham: reg }, { tenTiengAnh: reg }, { khauPhan: reg }];
    }

    // Lọc theo danh mục (hỗ trợ cả 1 ID hoặc mảng ID danh mục đang hiển thị)
    if (maDanhMuc && maDanhMuc !== "tat-ca") {
      dieuKien.maDanhMuc = Array.isArray(maDanhMuc) ? { $in: maDanhMuc } : maDanhMuc;
    }

    // Lọc theo trạng thái
    if (trangThai && trangThai !== "tat-ca") {
      dieuKien.trangThai = trangThai;
    }

    // Lọc theo nổi bật / bán chạy
    if (noiBat !== undefined) dieuKien.noiBat = Boolean(noiBat);
    if (banChay !== undefined) dieuKien.banChay = Boolean(banChay);

    const [tongSo, soDangBan, soHetHang, soNgungBan] = await Promise.all([
      SanPham.countDocuments(dieuKien),
      SanPham.countDocuments({ trangThai: "dang-ban" }),
      SanPham.countDocuments({ trangThai: "het-hang" }),
      SanPham.countDocuments({ trangThai: "ngung-ban" }),
    ]);

    const tongSoTrang = Math.ceil(tongSo / gioiHan) || 1;
    const trangHienTai = Math.max(1, Math.min(Number(trang), tongSoTrang));
    const boQua = (trangHienTai - 1) * gioiHan;

    let danhSach;
    if (sapXep === "gia-tang" || sapXep === "gia-giam") {
      const tatCa = await SanPham.find(dieuKien)
        .populate("maDanhMuc", "tenDanhMuc slug trangThai")
        .sort({ _id: 1 })
        .lean();
      const heSo = sapXep === "gia-tang" ? 1 : -1;
      const tinhGiaHieuLuc = (sp) =>
        sp.giaKhuyenMai > 0 && sp.giaKhuyenMai < sp.giaGoc ? sp.giaKhuyenMai : sp.giaGoc;
      tatCa.sort((a, b) => {
        const giaA = tinhGiaHieuLuc(a);
        const giaB = tinhGiaHieuLuc(b);
        return (giaA - giaB) * heSo;
      });
      danhSach = tatCa.slice(boQua, boQua + gioiHan);
    } else {
      danhSach = await SanPham.find(dieuKien)
        .populate("maDanhMuc", "tenDanhMuc slug trangThai")
        .sort(sapXep)
        .skip(boQua)
        .limit(gioiHan)
        .lean();
    }

    return {
      danhSach,
      tongSo,
      tongSoTrang,
      trangHienTai,
      gioiHan,
      thongKeNhanh: {
        dangBan: soDangBan,
        hetHang: soHetHang,
        ngungBan: soNgungBan,
      },
    };
  }

  /**
   * Lấy chi tiết món ăn theo ID
   */
  async layTheoId(id) {
    return await SanPham.findById(id).populate("maDanhMuc").lean();
  }

  /**
   * Lấy chi tiết món ăn theo Slug
   */
  async layTheoSlug(slug) {
    return await SanPham.findOne({ slug }).populate("maDanhMuc").lean();
  }

  /**
   * Tạo món ăn mới (Tự động sinh slug duy nhất & đồng bộ trạng thái tồn kho)
   */
  async taoMoi(duLieu) {
    let {
      tenSanPham,
      maDanhMuc,
      giaGoc,
      giaKhuyenMai,
      khauPhan,
      bienTheKhauPhan,
      bienTheKhauPhanJson,
      tuyChonThem,
      tuyChonThemJson,
      tenTiengAnh,
      moTa,
      hinhAnh,
      huyHieu,
      loaiHuyHieu,
      noiBat,
      banChay,
      soLuongTon,
      trangThai,
    } = duLieu;

    let slug = taoSlug(tenSanPham);
    const daCoSlug = await SanPham.findOne({ slug });
    if (daCoSlug) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const tonKho = soLuongTon !== undefined && soLuongTon !== "" ? Number(soLuongTon) : 100;
    let trangThaiChuan = trangThai || "dang-ban";
    if (tonKho <= 0 && trangThaiChuan === "dang-ban") {
      trangThaiChuan = "het-hang";
    }

    const spMoi = await SanPham.create({
      tenSanPham: tenSanPham.trim(),
      slug,
      maDanhMuc,
      giaGoc: Number(giaGoc) || 0,
      giaKhuyenMai: Number(giaKhuyenMai) || 0,
      khauPhan: khauPhan ? khauPhan.trim() : "1 phần",
      bienTheKhauPhan: chuanHoaBienTheKhauPhan(
        bienTheKhauPhanJson !== undefined ? bienTheKhauPhanJson : bienTheKhauPhan
      ),
      tuyChonThem: chuanHoaTuyChonThem(
        tuyChonThemJson !== undefined ? tuyChonThemJson : tuyChonThem
      ),
      tenTiengAnh: tenTiengAnh ? tenTiengAnh.trim() : "",
      moTa: moTa ? moTa.trim() : "",
      hinhAnh: hinhAnh && hinhAnh.trim() ? hinhAnh.trim() : "/images/trang-chu/thuc-don-01.jpg",
      huyHieu: huyHieu ? huyHieu.trim() : "",
      loaiHuyHieu: loaiHuyHieu || "secondary",
      noiBat: noiBat === true || noiBat === "on" || noiBat === "true",
      banChay: banChay === true || banChay === "on" || banChay === "true",
      soLuongTon: Math.max(0, tonKho),
      trangThai: trangThaiChuan,
    });

    phatThongBaoAdmin({
      loai: "kho-hang",
      tieuDe: `Thêm món mới: ${spMoi.tenSanPham}`,
      noiDung: `Tồn kho ban đầu: ${spMoi.soLuongTon} phần • Trạng thái: ${spMoi.trangThai}`,
      duongDan: "/admin/san-pham",
      bieuTuong: "utensils",
      mauSac: "success",
      lamMoiDashboard: true,
    });

    return spMoi;
  }

  /**
   * Cập nhật món ăn (Tự động cập nhật slug & đồng bộ trạng thái tồn kho thông minh)
   */
  async capNhat(id, duLieu) {
    let {
      tenSanPham,
      maDanhMuc,
      giaGoc,
      giaKhuyenMai,
      khauPhan,
      bienTheKhauPhan,
      bienTheKhauPhanJson,
      tuyChonThem,
      tuyChonThemJson,
      tenTiengAnh,
      moTa,
      hinhAnh,
      huyHieu,
      loaiHuyHieu,
      noiBat,
      banChay,
      soLuongTon,
      trangThai,
    } = duLieu;

    const tonKhoMoi = soLuongTon !== undefined && soLuongTon !== "" ? Math.max(0, Number(soLuongTon)) : undefined;
    let trangThaiMoi = trangThai;

    // Kiểm tra chéo giá khuyến mãi vs giá gốc hiện có trong DB (tránh lọt khi cập nhật từng phần)
    const spHienTai = await SanPham.findById(id).select("giaGoc giaKhuyenMai");
    if (!spHienTai) {
      return null;
    }
    const giaGocKiemTra =
      giaGoc !== undefined && giaGoc !== "" ? Number(giaGoc) : Number(spHienTai.giaGoc || 0);
    const giaKmKiemTra =
      giaKhuyenMai !== undefined
        ? Number(giaKhuyenMai) || 0
        : Number(spHienTai.giaKhuyenMai || 0);
    if (giaKmKiemTra > 0 && giaKmKiemTra >= giaGocKiemTra) {
      throw new Error("Giá khuyến mãi phải nhỏ hơn giá gốc (nhập 0 nếu không giảm giá)!");
    }

    // Đồng bộ thông minh giữa tồn kho và trạng thái bán
    if (tonKhoMoi !== undefined) {
      if (tonKhoMoi === 0 && trangThaiMoi === "dang-ban") {
        trangThaiMoi = "het-hang";
      } else if (tonKhoMoi > 0 && trangThaiMoi === "het-hang") {
        trangThaiMoi = "dang-ban";
      }
    }

    const duLieuCapNhat = {
      ...(tenSanPham && { tenSanPham: tenSanPham.trim() }),
      ...(maDanhMuc && { maDanhMuc }),
      ...(giaGoc !== undefined && giaGoc !== "" && { giaGoc: Number(giaGoc) }),
      ...(giaKhuyenMai !== undefined && { giaKhuyenMai: Number(giaKhuyenMai) || 0 }),
      ...(khauPhan !== undefined && { khauPhan: khauPhan.trim() || "1 phần" }),
      ...(duLieu.bienTheKhauPhanJson !== undefined || duLieu.bienTheKhauPhan !== undefined
        ? {
            bienTheKhauPhan: chuanHoaBienTheKhauPhan(
              duLieu.bienTheKhauPhanJson !== undefined ? duLieu.bienTheKhauPhanJson : duLieu.bienTheKhauPhan
            ),
          }
        : {}),
      ...(duLieu.tuyChonThemJson !== undefined || duLieu.tuyChonThem !== undefined
        ? {
            tuyChonThem: chuanHoaTuyChonThem(
              duLieu.tuyChonThemJson !== undefined ? duLieu.tuyChonThemJson : duLieu.tuyChonThem
            ),
          }
        : {}),
      ...(tenTiengAnh !== undefined && { tenTiengAnh: tenTiengAnh.trim() }),
      ...(moTa !== undefined && { moTa: moTa.trim() }),
      ...(hinhAnh !== undefined && hinhAnh.trim() !== "" && { hinhAnh: hinhAnh.trim() }),
      ...(huyHieu !== undefined && { huyHieu: huyHieu.trim() }),
      ...(loaiHuyHieu && { loaiHuyHieu }),
      ...(noiBat !== undefined && { noiBat: noiBat === true || noiBat === "on" || noiBat === "true" }),
      ...(banChay !== undefined && { banChay: banChay === true || banChay === "on" || banChay === "true" }),
      ...(tonKhoMoi !== undefined && { soLuongTon: tonKhoMoi }),
      ...(trangThaiMoi && { trangThai: trangThaiMoi }),
    };

    if (tenSanPham && tenSanPham.trim() !== "") {
      let slugMoi = taoSlug(tenSanPham);
      const trungSlug = await SanPham.findOne({ slug: slugMoi, _id: { $ne: id } });
      if (trungSlug) {
        slugMoi = `${slugMoi}-${Date.now().toString().slice(-4)}`;
      }
      duLieuCapNhat.slug = slugMoi;
    }

    const spCapNhat = await SanPham.findByIdAndUpdate(id, duLieuCapNhat, {
      returnDocument: "after",
      runValidators: true,
    }).populate("maDanhMuc", "tenDanhMuc slug");

    if (spCapNhat && (spCapNhat.soLuongTon <= 15 || spCapNhat.trangThai === "het-hang")) {
      phatThongBaoAdmin({
        loai: "kho-hang",
        tieuDe: `Cảnh báo tồn kho: ${spCapNhat.tenSanPham}`,
        noiDung: `Hiện còn ${spCapNhat.soLuongTon} phần (${spCapNhat.trangThai === "het-hang" ? "Hết hàng" : "Sắp hết"})`,
        duongDan: "/admin/san-pham",
        bieuTuong: "alert",
        mauSac: "warning",
        lamMoiDashboard: true,
      });
    }

    return spCapNhat;
  }

  /**
   * Xóa món ăn (Chặn xóa nếu món đang nằm trong đơn hàng chưa hoàn tất)
   */
  async xoa(id) {
    const sp = await SanPham.findById(id);
    if (!sp) {
      throw new Error("Không tìm thấy món ăn cần xóa!");
    }
    const donDangXuLy = await DonHang.countDocuments({
      "danhSachMon.maSanPham": id,
      trangThaiDonHang: { $in: ["cho-xac-nhan", "da-xac-nhan", "dang-che-bien", "dang-giao"] },
    });
    if (donDangXuLy > 0) {
      throw new Error(
        `Món "${sp.tenSanPham}" đang nằm trong ${donDangXuLy} đơn hàng đang xử lý — vui lòng gạt Ngừng bán thay vì xóa!`
      );
    }
    return await SanPham.findByIdAndDelete(id);
  }

  /**
   * Đổi trạng thái nhanh (Chặn bật bán nếu tồn kho = 0)
   */
  async doiTrangThai(id, trangThaiMoi) {
    const sp = await SanPham.findById(id);
    if (!sp) {
      throw new Error("Không tìm thấy món ăn!");
    }
    if (trangThaiMoi === "dang-ban" && (sp.soLuongTon || 0) <= 0) {
      throw new Error("Món ăn đang hết tồn kho (0 phần) — vui lòng nhập thêm kho trước khi mở bán!");
    }
    return await SanPham.findByIdAndUpdate(
      id,
      { trangThai: trangThaiMoi },
      { returnDocument: "after" }
    );
  }

  /**
   * Lấy tồn kho thực tế của danh sách món theo mảng ID (dùng đồng bộ giỏ hàng Client)
   */
  async layTonKhoTheoIds(rawIds = []) {
    if (!Array.isArray(rawIds) || rawIds.length === 0) return {};
    const dsSanPham = await SanPham.find({ _id: { $in: rawIds } })
      .select("_id soLuongTon trangThai")
      .lean();
    const tonKho = {};
    dsSanPham.forEach((sp) => {
      tonKho[String(sp._id)] = sp.trangThai === "dang-ban" ? Number(sp.soLuongTon) || 0 : 0;
    });
    return tonKho;
  }

  /**
   * Lấy chi tiết món ăn đang bán theo slug và 3 món gợi ý ngẫu nhiên cùng thuộc danh mục đang mở
   */
  async layChiTietTheoSlug(slug, dsIdDanhMucHienThi = []) {
    const sanPham = await SanPham.findOne({ slug, trangThai: "dang-ban" }).populate("maDanhMuc");
    if (!sanPham || (sanPham.maDanhMuc && sanPham.maDanhMuc.trangThai === "an")) {
      return null;
    }
    const monGoiY = await SanPham.aggregate([
      {
        $match: {
          _id: { $ne: sanPham._id },
          trangThai: "dang-ban",
          maDanhMuc: { $in: dsIdDanhMucHienThi },
        },
      },
      { $sample: { size: 3 } },
    ]);
    return { sanPham, monGoiY };
  }
}

module.exports = new SanPhamService();
