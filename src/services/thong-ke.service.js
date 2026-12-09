// Service Thống Kê: Cung cấp số liệu tổng quan và báo cáo chính xác 100% từ Database cho Dashboard Admin
const DonHang = require("../models/don-hang.model");
const SanPham = require("../models/san-pham.model");
const DanhMuc = require("../models/danh-muc.model");
const KhuyenMai = require("../models/khuyen-mai.model");
const NguoiDung = require("../models/nguoi-dung.model");

class ThongKeService {
  /**
   * Chuẩn hóa tham số đầu vào (hỗ trợ cả truyền string `khoangThoiGian` hoặc object `{ khoangThoiGian, tuNgay, denNgay }`)
   */
  chuanHoaThamSo(thamSo = "tat-ca") {
    if (typeof thamSo === "string") {
      return { khoangThoiGian: thamSo || "tat-ca", tuNgay: "", denNgay: "" };
    }
    return {
      khoangThoiGian: thamSo?.khoangThoiGian || "tat-ca",
      tuNgay: thamSo?.tuNgay || "",
      denNgay: thamSo?.denNgay || "",
    };
  }

  /**
   * Tạo điều kiện lọc thời gian và nhãn hiển thị theo mốc hoặc khoảng ngày tùy chỉnh
   */
  taoDieuKienThoiGian(thamSo = "tat-ca") {
    const { khoangThoiGian, tuNgay, denNgay } = this.chuanHoaThamSo(thamSo);
    const hienTai = new Date();
    const batDauHomNay = new Date(
      hienTai.getFullYear(),
      hienTai.getMonth(),
      hienTai.getDate(),
      0,
      0,
      0,
      0
    );

    // Ưu tiên nếu người dùng chọn khoảng Từ ngày -> Đến ngày tùy chỉnh
    if (tuNgay || denNgay) {
      const createdAt = {};
      let tuDate = null;
      let denDate = null;
      if (tuNgay) {
        tuDate = new Date(`${tuNgay}T00:00:00+07:00`);
        if (!isNaN(tuDate)) createdAt.$gte = tuDate;
      }
      if (denNgay) {
        denDate = new Date(`${denNgay}T23:59:59.999+07:00`);
        if (!isNaN(denDate)) createdAt.$lte = denDate;
      }
      if (Object.keys(createdAt).length > 0) {
        const nhanTu = tuNgay ? tuNgay.split("-").reverse().join("/") : "...";
        const nhanDen = denNgay ? denNgay.split("-").reverse().join("/") : "nay";
        return {
          dieuKien: { createdAt },
          nhanThoiGian: `${nhanTu} → ${nhanDen}`,
          mocBatDau: tuDate,
          mocKetThuc: denDate || hienTai,
          loaiKhoang: "tuy-chinh",
        };
      }
    }

    switch (khoangThoiGian) {
      case "hom-nay":
        return {
          dieuKien: { createdAt: { $gte: batDauHomNay } },
          nhanThoiGian: "Hôm nay",
          mocBatDau: batDauHomNay,
          mocKetThuc: hienTai,
          loaiKhoang: "hom-nay",
        };
      case "hom-qua": {
        const batDauHomQua = new Date(batDauHomNay);
        batDauHomQua.setDate(batDauHomQua.getDate() - 1);
        return {
          dieuKien: { createdAt: { $gte: batDauHomQua, $lt: batDauHomNay } },
          nhanThoiGian: "Hôm qua",
          mocBatDau: batDauHomQua,
          mocKetThuc: new Date(batDauHomNay.getTime() - 1),
          loaiKhoang: "hom-qua",
        };
      }
      case "7-ngay": {
        const bayNgayTruoc = new Date(batDauHomNay);
        bayNgayTruoc.setDate(bayNgayTruoc.getDate() - 6);
        return {
          dieuKien: { createdAt: { $gte: bayNgayTruoc } },
          nhanThoiGian: "7 ngày qua",
          mocBatDau: bayNgayTruoc,
          mocKetThuc: hienTai,
          loaiKhoang: "7-ngay",
        };
      }
      case "30-ngay": {
        const baMuoiNgayTruoc = new Date(batDauHomNay);
        baMuoiNgayTruoc.setDate(baMuoiNgayTruoc.getDate() - 29);
        return {
          dieuKien: { createdAt: { $gte: baMuoiNgayTruoc } },
          nhanThoiGian: "30 ngày qua",
          mocBatDau: baMuoiNgayTruoc,
          mocKetThuc: hienTai,
          loaiKhoang: "30-ngay",
        };
      }
      case "thang-nay": {
        const dauThang = new Date(hienTai.getFullYear(), hienTai.getMonth(), 1, 0, 0, 0, 0);
        return {
          dieuKien: { createdAt: { $gte: dauThang } },
          nhanThoiGian: `Tháng ${hienTai.getMonth() + 1}/${hienTai.getFullYear()}`,
          mocBatDau: dauThang,
          mocKetThuc: hienTai,
          loaiKhoang: "thang-nay",
        };
      }
      case "nam-nay": {
        const dauNam = new Date(hienTai.getFullYear(), 0, 1, 0, 0, 0, 0);
        return {
          dieuKien: { createdAt: { $gte: dauNam } },
          nhanThoiGian: `Năm ${hienTai.getFullYear()}`,
          mocBatDau: dauNam,
          mocKetThuc: hienTai,
          loaiKhoang: "nam-nay",
        };
      }
      default:
        return {
          dieuKien: {},
          nhanThoiGian: "Toàn thời gian",
          mocBatDau: null,
          mocKetThuc: hienTai,
          loaiKhoang: "tat-ca",
        };
    }
  }

  /**
   * Xây dựng dữ liệu Biểu đồ Doanh thu & Số đơn khớp 100% với bộ lọc thời gian
   */
  async xayDungDuLieuBieuDo({ dieuKien, loaiKhoang, mocBatDau, mocKetThuc }) {
    const donHangList = await DonHang.find(dieuKien)
      .select("tongThanhToan trangThaiDonHang trangThaiThanhToan createdAt")
      .sort({ createdAt: 1 })
      .lean();

    const tinhLaDoanhThuThuc = (dh) =>
      dh.trangThaiDonHang !== "da-huy" &&
      (dh.trangThaiDonHang === "da-giao" || dh.trangThaiThanhToan === "da-thanh-toan");

    const formatNgayVN = (dateObj) => {
      const vn = new Date(dateObj.getTime() + 7 * 3600 * 1000);
      const dd = String(vn.getUTCDate()).padStart(2, "0");
      const mm = String(vn.getUTCMonth() + 1).padStart(2, "0");
      return `${dd}/${mm}`;
    };

    const formatGioVN = (dateObj) => {
      const vn = new Date(dateObj.getTime() + 7 * 3600 * 1000);
      const hh = String(vn.getUTCHours()).padStart(2, "0");
      return `${hh}:00`;
    };

    const chartLabels = [];
    const chartRevenue = []; // Doanh thu thực thu (đã giao hoặc đã thanh toán)
    const chartOrderValue = []; // Tổng giá trị đơn đặt (không tính đơn hủy)
    const chartOrders = []; // Số lượng đơn hàng

    // TRƯỜNG HỢP 1: Hôm nay hoặc Hôm qua -> Chia theo khung giờ trong ngày (00:00 -> 23:00)
    if (loaiKhoang === "hom-nay" || loaiKhoang === "hom-qua") {
      const khungGio = ["00:00", "06:00", "09:00", "12:00", "15:00", "18:00", "21:00"];
      const mapGio = new Map();
      khungGio.forEach((g) => mapGio.set(g, { rev: 0, val: 0, cnt: 0 }));

      for (const dh of donHangList) {
        const gio = formatGioVN(new Date(dh.createdAt));
        if (!mapGio.has(gio)) {
          mapGio.set(gio, { rev: 0, val: 0, cnt: 0 });
        }
        const bucket = mapGio.get(gio);
        bucket.cnt += 1;
        if (dh.trangThaiDonHang !== "da-huy") {
          bucket.val += Number(dh.tongThanhToan || 0);
        }
        if (tinhLaDoanhThuThuc(dh)) {
          bucket.rev += Number(dh.tongThanhToan || 0);
        }
      }

      const sortedKeys = Array.from(mapGio.keys()).sort();
      for (const k of sortedKeys) {
        const b = mapGio.get(k);
        chartLabels.push(k);
        chartRevenue.push(b.rev);
        chartOrderValue.push(b.val);
        chartOrders.push(b.cnt);
      }
      return { chartLabels, chartRevenue, chartOrderValue, chartOrders };
    }

    // TRƯỜNG HỢP 2: 7 ngày, 30 ngày, Tháng này, hoặc Tùy chỉnh <= 45 ngày -> Liệt kê liên tục từng ngày
    const soNgayKhoang =
      mocBatDau && mocKetThuc
        ? Math.ceil((mocKetThuc.getTime() - mocBatDau.getTime()) / (24 * 3600 * 1000)) + 1
        : 0;

    if (
      loaiKhoang === "7-ngay" ||
      loaiKhoang === "30-ngay" ||
      loaiKhoang === "thang-nay" ||
      (loaiKhoang === "tuy-chinh" && soNgayKhoang >= 1 && soNgayKhoang <= 45)
    ) {
      const mapNgay = new Map();
      const start = new Date(mocBatDau);
      start.setHours(0, 0, 0, 0);
      const end = new Date(mocKetThuc);
      end.setHours(23, 59, 59, 999);

      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const lbl = formatNgayVN(d);
        if (!mapNgay.has(lbl)) {
          mapNgay.set(lbl, { rev: 0, val: 0, cnt: 0 });
        }
      }

      for (const dh of donHangList) {
        const lbl = formatNgayVN(new Date(dh.createdAt));
        if (!mapNgay.has(lbl)) {
          mapNgay.set(lbl, { rev: 0, val: 0, cnt: 0 });
        }
        const b = mapNgay.get(lbl);
        b.cnt += 1;
        if (dh.trangThaiDonHang !== "da-huy") {
          b.val += Number(dh.tongThanhToan || 0);
        }
        if (tinhLaDoanhThuThuc(dh)) {
          b.rev += Number(dh.tongThanhToan || 0);
        }
      }

      for (const [lbl, b] of mapNgay.entries()) {
        chartLabels.push(lbl);
        chartRevenue.push(b.rev);
        chartOrderValue.push(b.val);
        chartOrders.push(b.cnt);
      }
      return { chartLabels, chartRevenue, chartOrderValue, chartOrders };
    }

    // TRƯỜNG HỢP 3: Toàn thời gian ("tat-ca"), "nam-nay", hoặc khoảng ngày rộng
    // Hiển thị toàn bộ các mốc ngày có phát sinh đơn hàng + 7 ngày gần nhất để biểu đồ luôn thấy rõ 100% doanh thu thật
    const mapMoc = new Map();

    // Đưa tất cả ngày có đơn hàng thật vào trước
    for (const dh of donHangList) {
      const lbl = formatNgayVN(new Date(dh.createdAt));
      if (!mapMoc.has(lbl)) {
        mapMoc.set(lbl, {
          rev: 0,
          val: 0,
          cnt: 0,
          sortTime: new Date(dh.createdAt).setHours(0, 0, 0, 0),
        });
      }
      const b = mapMoc.get(lbl);
      b.cnt += 1;
      if (dh.trangThaiDonHang !== "da-huy") {
        b.val += Number(dh.tongThanhToan || 0);
      }
      if (tinhLaDoanhThuThuc(dh)) {
        b.rev += Number(dh.tongThanhToan || 0);
      }
    }

    // Bổ sung thêm 5 ngày gần đây để biểu đồ có đường xu hướng tới hiện tại
    for (let i = 4; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);
      const lbl = formatNgayVN(d);
      if (!mapMoc.has(lbl)) {
        mapMoc.set(lbl, { rev: 0, val: 0, cnt: 0, sortTime: d.getTime() });
      }
    }

    const danhSachMoc = Array.from(mapMoc.entries()).sort((a, b) => a[1].sortTime - b[1].sortTime);
    for (const [lbl, b] of danhSachMoc) {
      chartLabels.push(lbl);
      chartRevenue.push(b.rev);
      chartOrderValue.push(b.val);
      chartOrders.push(b.cnt);
    }

    return { chartLabels, chartRevenue, chartOrderValue, chartOrders };
  }

  /**
   * Lấy tổng quan các chỉ số kinh doanh chính (KPI Cards & Charts)
   */
  async layTongQuan(thamSo = "tat-ca") {
    const { khoangThoiGian, tuNgay, denNgay } = this.chuanHoaThamSo(thamSo);
    const { dieuKien: locThoiGian, nhanThoiGian, mocBatDau, mocKetThuc, loaiKhoang } =
      this.taoDieuKienThoiGian({ khoangThoiGian, tuNgay, denNgay });

    // 1. Thống kê số lượng đơn hàng theo đầy đủ 6 trạng thái trong Database
    const [
      tongDonHang,
      donChoXacNhan,
      donDaXacNhan,
      donDangCheBien,
      donDangGiao,
      donHoanTat,
      donDaHuy,
    ] = await Promise.all([
      DonHang.countDocuments(locThoiGian),
      DonHang.countDocuments({ ...locThoiGian, trangThaiDonHang: "cho-xac-nhan" }),
      DonHang.countDocuments({ ...locThoiGian, trangThaiDonHang: "da-xac-nhan" }),
      DonHang.countDocuments({ ...locThoiGian, trangThaiDonHang: "dang-che-bien" }),
      DonHang.countDocuments({ ...locThoiGian, trangThaiDonHang: "dang-giao" }),
      DonHang.countDocuments({ ...locThoiGian, trangThaiDonHang: "da-giao" }),
      DonHang.countDocuments({ ...locThoiGian, trangThaiDonHang: "da-huy" }),
    ]);

    // 2. Tổng doanh thu thực thu & Tổng giá trị đơn đặt trong khoảng thời gian đã chọn
    const [ketQuaDoanhThu, ketQuaGiaTriDon] = await Promise.all([
      DonHang.aggregate([
        {
          $match: {
            ...locThoiGian,
            trangThaiDonHang: { $ne: "da-huy" },
            $or: [{ trangThaiThanhToan: "da-thanh-toan" }, { trangThaiDonHang: "da-giao" }],
          },
        },
        {
          $group: {
            _id: null,
            tongDoanhThu: { $sum: "$tongThanhToan" },
          },
        },
      ]),
      DonHang.aggregate([
        {
          $match: {
            ...locThoiGian,
            trangThaiDonHang: { $ne: "da-huy" },
          },
        },
        {
          $group: {
            _id: null,
            tongGiaTriDon: { $sum: "$tongThanhToan" },
          },
        },
      ]),
    ]);

    const tongDoanhThu = ketQuaDoanhThu.length > 0 ? ketQuaDoanhThu[0].tongDoanhThu : 0;
    const tongGiaTriDonDat = ketQuaGiaTriDon.length > 0 ? ketQuaGiaTriDon[0].tongGiaTriDon : 0;

    // 3. Số lượng món ăn, danh mục và người dùng
    const [
      tongSanPham,
      sanPhamDangBan,
      sanPhamHetHang,
      tongDanhMuc,
      tongKhachHang,
      tongNguoiDung,
      donHangMoiNhat,
      monBanChayNhat,
    ] = await Promise.all([
      SanPham.countDocuments(),
      SanPham.countDocuments({ trangThai: "dang-ban" }),
      SanPham.countDocuments({ trangThai: "het-hang" }),
      DanhMuc.countDocuments(),
      NguoiDung.countDocuments({ vaiTro: "khach-hang" }),
      NguoiDung.countDocuments(),
      DonHang.find(locThoiGian)
        .populate("maNguoiDung", "hoTen email")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      SanPham.find({ trangThai: { $ne: "ngung-ban" } })
        .populate("maDanhMuc", "tenDanhMuc")
        .sort({ daBan: -1 })
        .limit(5)
        .lean(),
    ]);

    // 4. Cơ cấu đầy đủ 6 trạng thái đơn hàng
    const donutLabels = [
      "Chờ xác nhận",
      "Đã nhận đơn",
      "Đang chiên gà",
      "Đang giao hàng",
      "Giao thành công",
      "Đã hủy",
    ];
    const donutCounts = [
      donChoXacNhan,
      donDaXacNhan,
      donDangCheBien,
      donDangGiao,
      donHoanTat,
      donDaHuy,
    ];
    const donutColors = ["#FFA726", "#29B6F6", "#AB47BC", "#1E88E5", "#66BB6A", "#EF5350"];

    // 5. Dữ liệu biểu đồ động theo đúng bộ lọc thời gian
    const { chartLabels, chartRevenue, chartOrderValue, chartOrders } =
      await this.xayDungDuLieuBieuDo({
        dieuKien: locThoiGian,
        loaiKhoang,
        mocBatDau,
        mocKetThuc,
      });

    return {
      khoangThoiGian: tuNgay || denNgay ? "tuy-chinh" : khoangThoiGian,
      tuNgay,
      denNgay,
      nhanThoiGian,
      tongDoanhThu,
      tongGiaTriDonDat,
      tongDonHang,
      donChoXacNhan,
      donDaXacNhan,
      donDangCheBien,
      donDangGiao,
      donHoanTat,
      donDaHuy,
      donDangXuLy: donDaXacNhan + donDangCheBien + donDangGiao,
      tongSanPham,
      sanPhamDangBan,
      sanPhamHetHang,
      tongDanhMuc,
      tongKhachHang,
      tongNguoiDung,
      donHangMoiNhat,
      monBanChayNhat,
      chartLabels,
      chartRevenue,
      chartOrderValue,
      chartOrders,
      donutLabels,
      donutCounts,
      donutColors,
    };
  }

  /**
   * Tổng hợp luồng thông báo sự kiện hệ thống thời gian thực (Chuẩn Facebook Notification Center)
   */
  async layDanhSachThongBao() {
    const [
      donHangGanDay,
      monSapHet,
      khuyenMaiList,
      khachMoi,
      soDonChoDuyet,
      soDonDangXuLy,
      tongDonHang,
      soMonSapHet,
      tongSanPham,
      tongDanhMuc,
      soVoucherHoatDong,
      soUserBiKhoa,
      tongNguoiDung,
    ] = await Promise.all([
      DonHang.find()
        .select(
          "maDonHang thongTinNguoiNhan danhSachMon tongThanhToan trangThaiDonHang trangThaiThanhToan phuongThucThanhToan createdAt updatedAt"
        )
        .sort({ updatedAt: -1, createdAt: -1 })
        .limit(10)
        .lean(),
      SanPham.find({ $or: [{ soLuongTon: { $lte: 15 } }, { trangThai: "het-hang" }] })
        .select("tenSanPham soLuongTon trangThai hinhAnh updatedAt")
        .sort({ soLuongTon: 1 })
        .limit(5)
        .lean(),
      KhuyenMai.find({ trangThai: "hoat-dong" })
        .select("maCode tieuDe giaTriGiam loaiGiamGia daSuDung soLuong createdAt")
        .sort({ createdAt: -1 })
        .limit(3)
        .lean(),
      NguoiDung.find({ vaiTro: "khach-hang" })
        .select("hoTen email trangThai createdAt")
        .sort({ createdAt: -1 })
        .limit(4)
        .lean(),
      DonHang.countDocuments({ trangThaiDonHang: "cho-xac-nhan" }),
      DonHang.countDocuments({
        trangThaiDonHang: { $in: ["da-xac-nhan", "dang-che-bien", "dang-giao"] },
      }),
      DonHang.countDocuments(),
      SanPham.countDocuments({ $or: [{ soLuongTon: { $lte: 10 } }, { trangThai: "het-hang" }] }),
      SanPham.countDocuments(),
      DanhMuc.countDocuments(),
      KhuyenMai.countDocuments({ trangThai: "hoat-dong" }),
      NguoiDung.countDocuments({ trangThai: "khoa" }),
      NguoiDung.countDocuments(),
    ]);

    const thongBaoList = [];

    // 1. Sự kiện Đơn hàng (Đơn chờ duyệt, đang chiên, đang giao, hoàn tất, đã hủy)
    for (const dh of donHangGanDay) {
      const tenKhach = dh.thongTinNguoiNhan?.hoTen || "Khách hàng";
      const soMon = (dh.danhSachMon || []).reduce((s, m) => s + (m.soLuong || 1), 0);
      const tienFormatted = Number(dh.tongThanhToan || 0).toLocaleString("vi-VN") + "đ";

      let loai = "order_new";
      let tieuDe = "";
      let uuTien = 1;

      if (dh.trangThaiDonHang === "cho-xac-nhan") {
        loai = "order_pending";
        uuTien = 3;
        tieuDe = `<strong>${tenKhach}</strong> vừa đặt đơn hàng mới <strong>#${dh.maDonHang}</strong> (${soMon} món • <strong>${tienFormatted}</strong>) đang chờ bạn duyệt.`;
      } else if (dh.trangThaiDonHang === "dang-che-bien") {
        loai = "order_cooking";
        uuTien = 2;
        tieuDe = `Đơn hàng <strong>#${dh.maDonHang}</strong> của <strong>${tenKhach}</strong> đang được bếp chiên gà (${tienFormatted}).`;
      } else if (dh.trangThaiDonHang === "dang-giao") {
        loai = "order_shipping";
        uuTien = 2;
        tieuDe = `Đơn hàng <strong>#${dh.maDonHang}</strong> của <strong>${tenKhach}</strong> đang trên đường giao (${tienFormatted}).`;
      } else if (dh.trangThaiDonHang === "da-giao") {
        loai = "order_done";
        tieuDe = `Đơn hàng <strong>#${dh.maDonHang}</strong> (${tenKhach}) đã giao hoàn tất và thu <strong>${tienFormatted}</strong>.`;
      } else if (dh.trangThaiDonHang === "da-huy") {
        loai = "order_cancel";
        tieuDe = `Đơn hàng <strong>#${dh.maDonHang}</strong> (${tenKhach}) đã bị hủy.`;
      } else {
        loai = "order_confirmed";
        tieuDe = `Đơn hàng <strong>#${dh.maDonHang}</strong> của <strong>${tenKhach}</strong> đã được xác nhận (${tienFormatted}).`;
      }

      thongBaoList.push({
        id: `ord_${dh._id}_${dh.trangThaiDonHang}`,
        category: "don-hang",
        type: loai,
        html: tieuDe,
        url: `/admin/don-hang?openOrder=${dh._id}`,
        createdAt: dh.updatedAt || dh.createdAt,
        priority: uuTien,
      });
    }

    // 2. Sự kiện Cảnh báo Tồn kho & Thực đơn bếp
    for (const sp of monSapHet) {
      const hetHan = sp.soLuongTon <= 0 || sp.trangThai === "het-hang";
      thongBaoList.push({
        id: `stk_${sp._id}_${sp.soLuongTon}`,
        category: "he-thong",
        type: hetHan ? "stock_out" : "stock_low",
        html: hetHan
          ? `Món <strong>${sp.tenSanPham}</strong> đã <strong>hết hàng trong bếp</strong>! Hãy bổ sung tồn kho ngay.`
          : `Món <strong>${sp.tenSanPham}</strong> chỉ còn <strong>${sp.soLuongTon} phần</strong> trong kho bếp.`,
        url: `/admin/san-pham?openEdit=${sp._id}`,
        createdAt: sp.updatedAt || new Date(),
        priority: hetHan ? 3 : 2,
      });
    }

    // 3. Sự kiện Mã khuyến mãi đang chạy
    for (const km of khuyenMaiList) {
      thongBaoList.push({
        id: `vch_${km._id}`,
        category: "he-thong",
        type: "voucher_active",
        html: `Mã giảm giá <strong>${km.maCode}</strong> (${km.tieuDe}) đang hoạt động — Đã dùng <strong>${km.daSuDung}/${km.soLuong}</strong> lượt.`,
        url: `/admin/khuyen-mai?openEdit=${km._id}`,
        createdAt: km.createdAt,
        priority: 1,
      });
    }

    // 4. Sự kiện Tài khoản khách hàng
    for (const nd of khachMoi) {
      thongBaoList.push({
        id: `usr_${nd._id}_${nd.trangThai}`,
        category: "he-thong",
        type: nd.trangThai === "khoa" ? "user_locked" : "user_new",
        html:
          nd.trangThai === "khoa"
            ? `Tài khoản khách hàng <strong>${nd.hoTen}</strong> (${nd.email}) hiện đang ở trạng thái <strong>Đã khóa</strong>.`
            : `Khách hàng <strong>${nd.hoTen}</strong> (${nd.email}) đã đăng ký tài khoản thành viên ChipChip.`,
        url: `/admin/nguoi-dung?openEdit=${nd._id}`,
        createdAt: nd.createdAt,
        priority: 1,
      });
    }

    // Sắp xếp ưu tiên các sự kiện nóng (đơn chờ duyệt, hết hàng) và thời gian mới nhất
    thongBaoList.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return {
      soDonChoDuyet,
      tongThongBao: thongBaoList.length,
      danhSach: thongBaoList.slice(0, 18),
      sidebarCounts: {
        donChoDuyet: soDonChoDuyet,
        donDangXuLy: soDonDangXuLy,
        tongDonHang,
        monCanXuLy: soMonSapHet,
        tongSanPham,
        tongDanhMuc,
        voucherDangChay: soVoucherHoatDong,
        taiKhoanBiKhoa: soUserBiKhoa,
        tongNguoiDung,
      },
    };
  }
}

module.exports = new ThongKeService();
