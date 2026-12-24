// src/lib/roles.ts
// Luật phân quyền dùng chung cho giao diện và server action. Hàng rào thật là RLS (db/004_owner_role.sql);
// các hàm ở đây chỉ để ẩn nút không dùng được và báo lỗi rõ ràng.

export type Role = 'student' | 'lecturer' | 'admin' | 'owner';
type MaybeRole = Role | string | null | undefined;

// Đuôi email của tài khoản admin do owner tạo. ⚠️ Đuôi email chỉ để dễ nhận ra, KHÔNG tự cho quyền gì.
// ".internal" được ICANN dành riêng cho mạng nội bộ, không ai đăng ký được → không ai nhận được email đặt lại mật khẩu.
export const ADMIN_EMAIL_DOMAIN = 'courflect.internal';

// Được vào trang /admin
export const isStaff = (role: MaybeRole) => role === 'admin' || role === 'owner';

// Vai trò mà người này được cấp cho người khác. Không ai cấp được 'owner' từ web (chỉ bằng SQL).
export function assignableRoles(actor: MaybeRole): Role[] {
  if (actor === 'owner') return ['student', 'lecturer', 'admin'];
  if (actor === 'admin') return ['student', 'lecturer'];
  return [];
}

// Có được sửa dòng của người đang giữ vai trò `target` không: owner không ai sửa, admin chỉ owner sửa.
export function canEditUser(actor: MaybeRole, target: MaybeRole) {
  if (target === 'owner') return false;
  return actor === 'owner' || (actor === 'admin' && target !== 'admin');
}
