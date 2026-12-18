import { z } from 'zod';

/*
 * Schema dùng chung cho form ở web và body request ở API.
 * Message của mỗi lỗi là một key dịch (vd "passwordTooShort"): web dịch qua namespace
 * "Validation" trong messages, nên lỗi do API trả về và lỗi kiểm tra ngay trên form
 * hiển thị giống nhau.
 */

/** Key dịch của lỗi validation (namespace "Validation" ở web). Web có test bảo đảm key nào cũng có bản dịch. */
export const ValidationMessage = {
  required: 'required',
  tooLong: 'tooLong',
  emailInvalid: 'emailInvalid',
  passwordTooShort: 'passwordTooShort',
  passwordTooLong: 'passwordTooLong',
  imageTypeInvalid: 'imageTypeInvalid',
  imageTooLarge: 'imageTooLarge',
} as const;
export type ValidationMessage = (typeof ValidationMessage)[keyof typeof ValidationMessage];

const M = ValidationMessage;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const NAME_MAX_LENGTH = 50;

/** Email: bỏ khoảng trắng, chữ thường, rồi kiểm tra định dạng */
export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: M.emailInvalid }));

/** Mật khẩu mới (đăng ký, đặt lại). Đăng nhập không kiểm tra độ dài, để mật khẩu đặt theo quy tắc cũ vẫn dùng được. */
export const newPasswordField = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { error: M.passwordTooShort })
  .max(PASSWORD_MAX_LENGTH, { error: M.passwordTooLong });

export const nameField = z
  .string()
  .trim()
  .min(1, { error: M.required })
  .max(NAME_MAX_LENGTH, { error: M.tooLong });

export const signUpSchema = z.object({
  firstName: nameField,
  lastName: nameField,
  email: emailField,
  password: newPasswordField,
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, { error: M.required }),
});
export type SignInInput = z.infer<typeof signInSchema>;

/** Quên mật khẩu */
export const emailSchema = z.object({ email: emailField });
export type EmailInput = z.infer<typeof emailSchema>;

/** Token lấy từ link trong email (xác minh email, đặt lại mật khẩu) */
const linkToken = z.string().min(1, { error: M.required }).max(256);

export const verifyEmailSchema = z.object({ token: linkToken });
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const resetPasswordSchema = z.object({
  token: linkToken,
  password: newPasswordField,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** Các cách đăng nhập đang bật, để web ẩn nút Google khi chưa cấu hình */
export interface AuthProviders {
  google: boolean;
}
