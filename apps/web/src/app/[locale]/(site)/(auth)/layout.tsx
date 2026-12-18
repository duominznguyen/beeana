/** Các trang đăng nhập, đăng ký, mật khẩu, xác minh email: một thẻ ở giữa trang */
export default function AuthLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <div className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-16">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
