// Service Khuyến Mãi: Xử lý mã giảm giá / voucher khuyến mãi ChipChip
const KhuyenMai = require("../models/khuyen-mai.model");
const { parseNgayVN } = require("../utils/dinh-dang.util");

class KhuyenMaiService {
  /**
   * Tự động đồng bộ trạng thái "het-han" cho các mã đã quá ngày kết thúc hoặc hết lượt dùng
   */
  async dongBoTrangThaiHetHan() {
    const homNay = new Date();
    await KhuyenMai.updateMany(
      {
        trangThai: "hoat-dong",
        $or: [
          { ngayKetThuc: { $ne: null, $lt: homNay } },
          { soLuong: { $gt: 0 }, $expr: { $gte: ["$daSuDung", "$soLuong"] } },
        ],
      },
      { $set: { trangThai: "het-han" } }
    );
  }

  /**
   * Lấy danh sách khuyến mãi
   */
  async layDanhSach(dieuKien = {}, sapXep = { createdAt: -1 }) {
    await this.dongBoTrangThaiHetHan();
    return await KhuyenMai.find(dieuKien).sort(sapXep).lean();
  }

  /**
   * Lấy chi tiết khuyến mãi theo ID
   */
  async layTheoId(id) {
    return await KhuyenMai.findById(id).lean();
  }

  /**
   * Lấy theo mã code (Chỉ lấy mã còn hiệu lực)
   */
  async layTheoCode(maCode) {
    if (!maCode) return null;
    await this.dongBoTrangThaiHetHan();
    return await KhuyenMai.findOne({
      maCode: maCode.trim().toUpperCase(),
      trangThai: "hoat-dong",
    }).lean();
  }

  /**
   * Thêm khuyến mãi mới
   */
  async taoMoi(duLieu) {
    const {
      maCode,
      tieuDe,
      moTa,
      loaiGiamGia,
      giaTriGiam,
      giamToiDa,
      donHangToiThieu,
      soLuong,
      ngayBatDau,
      ngayKetThuc,
      trangThai,
    } = duLieu;

    const codeUpper = maCode.trim().toUpperCase();
    const tonTai = await KhuyenMai.findOne({ maCode: codeUpper });
    if (tonTai) {
      throw new Error(`Mã khuyến mãi '${codeUpper}' đã tồn tại!`);
    }

    return await KhuyenMai.create({
      maCode: codeUpper,
      tieuDe: tieuDe.trim(),
      moTa: moTa ? moTa.trim() : "",
      loaiGiamGia: loaiGiamGia || "phan-tram",
      giaTriGiam: Number(giaTriGiam),
      giamToiDa: Number(giamToiDa) || 0,
      donHangToiThieu: Number(donHangToiThieu) || 0,
      soLuong: Number(soLuong) || 100,
      ngayBatDau: ngayBatDau ? parseNgayVN(ngayBatDau, false) || new Date() : new Date(),
      ngayKetThuc: ngayKetThuc ? parseNgayVN(ngayKetThuc, true) : null,
      trangThai: trangThai || "hoat-dong",
    });
  }

  /**
   * Cập nhật khuyến mãi (Hỗ trợ đổi cả maCode và kiểm tra trùng)
   */
  async capNhat(id, duLieu) {
    const {
      maCode,
      tieuDe,
      moTa,
      loaiGiamGia,
      giaTriGiam,
      giamToiDa,
      donHangToiThieu,
      soLuong,
      ngayBatDau,
      ngayKetThuc,
      trangThai,
    } = duLieu;

    const hienTai = await KhuyenMai.findById(id);
    if (!hienTai) {
      return null;
    }

    if (soLuong !== undefined && soLuong !== "" && Number(soLuong) < (hienTai.daSuDung || 0)) {
      throw new Error(
        `Số lượng phát hành (${soLuong}) không thể nhỏ hơn số lượt khách đã sử dụng (${hienTai.daSuDung})!`
      );
    }

    const ngayKtKiemTra =
      ngayKetThuc !== undefined
        ? ngayKetThuc
          ? parseNgayVN(ngayKetThuc, true)
          : null
        : hienTai.ngayKetThuc;
    if ((trangThai || hienTai.trangThai) === "hoat-dong" && ngayKtKiemTra && new Date(ngayKtKiemTra) < new Date()) {
      throw new Error("Mã đã quá ngày kết thúc — vui lòng gia hạn Ngày kết thúc trước khi đặt Đang áp dụng!");
    }

    let codeUpper;
    if (maCode && maCode.trim()) {
      codeUpper = maCode.trim().toUpperCase();
      const trungCode = await KhuyenMai.findOne({
        maCode: codeUpper,
        _id: { $ne: id },
      });
      if (trungCode) {
        throw new Error(`Mã khuyến mãi '${codeUpper}' đã được sử dụng!`);
      }
    }

    return await KhuyenMai.findByIdAndUpdate(
      id,
      {
        ...(codeUpper && { maCode: codeUpper }),
        ...(tieuDe && { tieuDe: tieuDe.trim() }),
        ...(moTa !== undefined && { moTa: moTa.trim() }),
        ...(loaiGiamGia && { loaiGiamGia }),
        ...(giaTriGiam !== undefined && { giaTriGiam: Number(giaTriGiam) }),
        ...(giamToiDa !== undefined && { giamToiDa: Number(giamToiDa) || 0 }),
        ...(donHangToiThieu !== undefined && { donHangToiThieu: Number(donHangToiThieu) || 0 }),
        ...(soLuong !== undefined && { soLuong: Number(soLuong) }),
        ...(ngayBatDau !== undefined && { ngayBatDau: ngayBatDau ? parseNgayVN(ngayBatDau, false) || new Date() : new Date() }),
        ...(ngayKetThuc !== undefined && { ngayKetThuc: ngayKetThuc ? parseNgayVN(ngayKetThuc, true) : null }),
        ...(trangThai && { trangThai }),
      },
      { returnDocument: "after", runValidators: true }
    );
  }

  /**
   * Xóa khuyến mãi (Chặn xóa nếu mã đã có khách áp dụng để giữ lịch sử đối soát)
   */
  async xoa(id) {
    const km = await KhuyenMai.findById(id);
    if (!km) {
      throw new Error("Không tìm thấy mã khuyến mãi cần xóa!");
    }
    if ((km.daSuDung || 0) > 0) {
      throw new Error(
        `Mã "${km.maCode}" đã được áp dụng cho ${km.daSuDung} đơn hàng — vui lòng gạt Tạm dừng thay vì xóa!`
      );
    }
    return await KhuyenMai.findByIdAndDelete(id);
  }

  /**
   * Đổi trạng thái nhanh voucher (Chặn bật lại mã đã hết hạn hoặc hết lượt nếu chưa gia hạn)
   */
  async doiTrangThai(id, trangThaiMoi) {
    const km = await KhuyenMai.findById(id);
    if (!km) {
      throw new Error("Không tìm thấy mã khuyến mãi!");
    }
    if (trangThaiMoi === "hoat-dong") {
      const homNay = new Date();
      if (km.ngayKetThuc && new Date(km.ngayKetThuc) < homNay) {
        throw new Error("Mã đã quá hạn sử dụng — vui lòng bấm Sửa để gia hạn ngày kết thúc trước khi bật!");
      }
      if (km.soLuong > 0 && (km.daSuDung || 0) >= km.soLuong) {
        throw new Error("Mã đã hết lượt phát hành — vui lòng bấm Sửa để tăng số lượng trước khi bật!");
      }
    }
    return await KhuyenMai.findByIdAndUpdate(
      id,
      { trangThai: trangThaiMoi },
      { returnDocument: "after" }
    );
  }

  /**
   * Giữ chỗ nguyên tử 1 lượt sử dụng voucher (chặn race condition vượt trần soLuong)
   */
  async giuLuotSuDung(voucherId) {
    if (!voucherId) return null;
    const homNay = new Date();
    const voucher = await KhuyenMai.findOneAndUpdate(
      {
        _id: voucherId,
        trangThai: "hoat-dong",
        $and: [
          {
            $or: [
              { ngayBatDau: null },
              { ngayBatDau: { $exists: false } },
              { ngayBatDau: { $lte: homNay } },
            ],
          },
          {
            $or: [
              { ngayKetThuc: null },
              { ngayKetThuc: { $exists: false } },
              { ngayKetThuc: { $gte: homNay } },
            ],
          },
          {
            $or: [
              { soLuong: null },
              { soLuong: { $exists: false } },
              { soLuong: { $lte: 0 } },
              { $expr: { $lt: [{ $ifNull: ["$daSuDung", 0] }, "$soLuong"] } },
            ],
          },
        ],
      },
      { $inc: { daSuDung: 1 } },
      { returnDocument: "after" }
    );

    if (voucher && voucher.soLuong > 0 && voucher.daSuDung >= voucher.soLuong) {
      await KhuyenMai.updateOne(
        { _id: voucher._id, trangThai: "hoat-dong" },
        { $set: { trangThai: "het-han" } }
      );
    }

    return voucher;
  }

  /**
   * Hoàn lại 1 lượt sử dụng voucher khi đơn hàng bị hủy/xóa hoặc đặt hàng thất bại
   * Nếu mã trước đó chuyển sang 'het-han' chỉ vì hết lượt và hiện vẫn còn hạn sử dụng -> tự động mở lại 'hoat-dong'
   */
  async hoanLuotSuDung(maCode) {
    if (!maCode) return null;
    const codeUpper = String(maCode).trim().toUpperCase();
    if (!codeUpper) return null;

    const kmSauHoan = await KhuyenMai.findOneAndUpdate(
      { maCode: codeUpper, daSuDung: { $gt: 0 } },
      { $inc: { daSuDung: -1 } },
      { returnDocument: "after" }
    );
    if (!kmSauHoan) return null;

    const homNay = new Date();
    const conHan = !kmSauHoan.ngayKetThuc || new Date(kmSauHoan.ngayKetThuc) >= homNay;
    const conLuot = !kmSauHoan.soLuong || kmSauHoan.soLuong <= 0 || kmSauHoan.daSuDung < kmSauHoan.soLuong;

    if (kmSauHoan.trangThai === "het-han" && conHan && conLuot) {
      return await KhuyenMai.findOneAndUpdate(
        { _id: kmSauHoan._id, trangThai: "het-han" },
        { $set: { trangThai: "hoat-dong" } },
        { returnDocument: "after" }
      );
    }

    return kmSauHoan;
  }
}

module.exports = new KhuyenMaiService();
