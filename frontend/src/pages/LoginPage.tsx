import { Button, Form, Input, Typography, message } from "antd";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { login } from "../api/auth";
import { extractError } from "../api/http";
import { FastKhoLogo } from "../components/FastKhoLogo";
import { useAuthStore } from "../store/auth-store";

const DEMO_ACCOUNTS = [
  { label: "Điền nhanh Admin", username: "admin", password: "Admin@123" },
  { label: "Điền nhanh Manager HCM", username: "manager_hcm", password: "Manager@123" },
];

export function LoginPage() {
  const navigate = useNavigate();
  const accessToken = useAuthStore((state) => state.accessToken);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const setSession = useAuthStore((state) => state.setSession);
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm<{ username: string; password: string }>();

  if (!hasHydrated) {
    return null;
  }

  if (accessToken) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,480px)]">
      <aside className="login-panel hidden px-14 py-14 text-white lg:flex lg:flex-col lg:justify-between">
        <FastKhoLogo inverted />
        <div className="max-w-md">
          <p className="m-0 text-sm font-semibold text-blue-200">WMS cho SME & shop đa kênh</p>
          <h1 className="mt-3 text-balance text-[34px] font-semibold leading-tight tracking-tight">
            Kiểm soát tồn kho realtime, đóng gói đúng đơn, xử lý hàng hoàn nhanh.
          </h1>
          <ul className="mt-8 space-y-4 p-0">
            {[
              "Kiểm soát tồn kho đa kênh Shopee, TikTok, Lazada, Facebook",
              "Quét mã chống giao nhầm ngay tại bàn đóng gói",
              "Xử lý hàng hoàn và kiểm kê blind count trong cùng một kho",
            ].map((item) => (
              <li key={item} className="login-value">
                <span className="login-value__mark" />
                <span className="text-[15px] leading-6">{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="m-0 text-sm text-white/55">FastKho · Kho đúng ngữ cảnh · FEFO/FIFO</p>
      </aside>
      <main className="flex items-center justify-center bg-[var(--canvas)] px-6 py-12">
        <div className="w-full max-w-[380px] rounded-[10px] border border-[var(--border)] bg-white p-7">
          <div className="mb-6 lg:hidden">
            <FastKhoLogo />
          </div>
          <Typography.Title level={3} className="!mb-1 !text-[22px]">
            Đăng nhập
          </Typography.Title>
          <Typography.Paragraph type="secondary" className="!mb-5">
            Dùng tài khoản vận hành. SUPER_ADMIN thấy mọi kho; manager chỉ thấy kho được gán.
          </Typography.Paragraph>
          <div className="mb-5 flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <Button
                key={account.username}
                size="small"
                onClick={() => form.setFieldsValue({ username: account.username, password: account.password })}
              >
                {account.label}
              </Button>
            ))}
          </div>
          <Form
            form={form}
            layout="vertical"
            requiredMark={false}
            onFinish={async (values) => {
              setLoading(true);
              try {
                const payload = await login(values.username, values.password);
                setSession(payload.accessToken, payload.refreshToken, payload.user);
                message.success("Đăng nhập thành công");
                navigate("/");
              } catch (error) {
                message.error(extractError(error, "Sai tài khoản hoặc mật khẩu"));
              } finally {
                setLoading(false);
              }
            }}
          >
            <Form.Item name="username" label="Tên đăng nhập" rules={[{ required: true, message: "Nhập username" }]}>
              <Input autoComplete="username" size="large" />
            </Form.Item>
            <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: "Nhập mật khẩu" }]}>
              <Input.Password autoComplete="current-password" size="large" />
            </Form.Item>
            <Button type="primary" htmlType="submit" size="large" block loading={loading}>
              Vào hệ thống
            </Button>
          </Form>
        </div>
      </main>
    </div>
  );
}
