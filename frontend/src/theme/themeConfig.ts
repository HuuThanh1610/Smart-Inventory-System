import type { ThemeConfig } from "antd";

export const brand = {
  primary: "#2563EB",
  primaryHover: "#1D4ED8",
  primarySoft: "#EFF6FF",
  canvas: "#F8FAFC",
  surface: "#FFFFFF",
  border: "#E2E8F0",
  ink: "#0F172A",
  body: "#334155",
  muted: "#64748B",
  header: "#475569",
  hover: "#F1F5F9",
  success: "#10B981",
  warning: "#F59E0B",
  danger: "#EF4444",
  sidebar: "#FFFFFF",
  sidebarInk: "#0F172A",
} as const;

export const channelColors = {
  SHOPEE: "#EE4D2D",
  TIKTOK: "#111827",
  LAZADA: "#0F146D",
  FACEBOOK: "#1877F2",
  MANUAL: "#64748B",
} as const;

export const fontFamily =
  '"Plus Jakarta Sans", Inter, system-ui, -apple-system, sans-serif';

export const themeConfig: ThemeConfig = {
  token: {
    colorPrimary: brand.primary,
    colorSuccess: brand.success,
    colorWarning: brand.warning,
    colorError: brand.danger,
    colorInfo: brand.primary,
    colorText: brand.ink,
    colorTextSecondary: brand.muted,
    colorTextTertiary: brand.muted,
    colorBorder: brand.border,
    colorBorderSecondary: brand.border,
    colorBgLayout: brand.canvas,
    colorBgContainer: brand.surface,
    colorBgElevated: brand.surface,
    colorLink: brand.primary,
    borderRadius: 10,
    borderRadiusLG: 10,
    borderRadiusSM: 8,
    fontFamily,
    fontSize: 14,
    controlHeight: 36,
    controlHeightLG: 40,
    boxShadow: "none",
    boxShadowSecondary: "none",
    wireframe: false,
  },
  components: {
    Layout: {
      bodyBg: brand.canvas,
      headerBg: "rgba(255,255,255,0.86)",
      siderBg: brand.sidebar,
      triggerBg: brand.canvas,
      triggerColor: brand.body,
    },
    Menu: {
      itemBg: "transparent",
      itemColor: brand.body,
      itemHoverBg: brand.hover,
      itemHoverColor: brand.ink,
      itemSelectedBg: brand.primarySoft,
      itemSelectedColor: brand.primaryHover,
      itemActiveBg: brand.primarySoft,
      itemBorderRadius: 8,
      itemMarginInline: 8,
      itemMarginBlock: 2,
      itemPaddingInline: 12,
      subMenuItemBg: "transparent",
      groupTitleColor: brand.muted,
      iconSize: 16,
      collapsedIconSize: 16,
    },
    Button: {
      borderRadius: 8,
      controlHeight: 36,
      controlHeightLG: 40,
      fontWeight: 600,
      primaryShadow: "none",
      defaultShadow: "none",
      dangerShadow: "none",
    },
    Input: {
      borderRadius: 8,
      controlHeight: 36,
      controlHeightLG: 40,
      activeShadow: "0 0 0 3px rgba(37, 99, 235, 0.12)",
    },
    Select: {
      borderRadius: 8,
      controlHeight: 36,
    },
    Card: {
      borderRadiusLG: 10,
      paddingLG: 20,
      colorBorderSecondary: brand.border,
    },
    Modal: {
      borderRadiusLG: 10,
    },
    Drawer: {
      colorBgElevated: brand.surface,
    },
    Table: {
      headerBg: brand.canvas,
      headerColor: brand.header,
      headerSplitColor: brand.border,
      rowHoverBg: brand.hover,
      borderColor: brand.border,
      cellPaddingBlock: 12,
      cellPaddingInline: 16,
      headerBorderRadius: 0,
    },
    Tag: {
      borderRadiusSM: 999,
      defaultBg: brand.hover,
      defaultColor: brand.header,
    },
    Tabs: {
      itemColor: brand.muted,
      itemSelectedColor: brand.ink,
      inkBarColor: brand.primary,
      itemHoverColor: brand.ink,
    },
    Segmented: {
      itemSelectedBg: brand.surface,
      itemSelectedColor: brand.ink,
      trackBg: brand.hover,
    },
    Progress: {
      defaultColor: brand.primary,
      remainingColor: "#E2E8F0",
    },
    Tooltip: {
      borderRadius: 8,
    },
    Empty: {
      colorTextDescription: brand.muted,
    },
  },
};
