import React, { useEffect, useState } from "react";
import {
  Home,
  FilePlus2,
  Calculator,
  Images,
  ClipboardList,
  ShieldCheck,
  Menu,
  X,
} from "lucide-react";

export type NavTabId = "home" | "create" | "pricing" | "reference" | "process";

interface NavTabItem {
  id: NavTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TABS: NavTabItem[] = [
  { id: "home", label: "Trang chủ", icon: Home },
  { id: "create", label: "Lập hồ sơ AI", icon: FilePlus2 },
  { id: "pricing", label: "Đơn giá", icon: Calculator },
  { id: "reference", label: "Tham khảo", icon: Images },
  { id: "process", label: "Quy trình", icon: ClipboardList },
];

// 4 tab ưu tiên đưa xuống thanh đáy trên mobile
const MOBILE_PRIMARY_IDS: NavTabId[] = ["home", "create", "pricing", "reference"];

export interface NavigationProps {
  activeTab: NavTabId | "";
  onChangeTab: (tabId: NavTabId) => void;
  isAdmin?: boolean;
  onOpenAdmin?: () => void;
}

export default function Navigation({
  activeTab,
  onChangeTab,
  isAdmin = false,
  onOpenAdmin,
}: NavigationProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Tự động cuộn lên đầu trang mỗi khi đổi tab
  useEffect(() => {
    if (activeTab) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [activeTab]);

  const handleSelectTab = (tabId: NavTabId) => {
    onChangeTab(tabId);
    setMobileMenuOpen(false);
  };

  const mobilePrimaryTabs = TABS.filter((t) =>
    MOBILE_PRIMARY_IDS.includes(t.id)
  );
  const isOverflowTabActive =
    activeTab !== "" && !MOBILE_PRIMARY_IDS.includes(activeTab);

  return (
    <>
      {/* ===== DESKTOP & TABLET HEADER ===== */}
      <header className="fixed top-0 inset-x-0 z-40 h-16 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Logo */}
          <button
            type="button"
            onClick={() => handleSelectTab("home")}
            className="flex items-center gap-2.5 shrink-0 text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center text-sky-400 font-bold text-sm">
              PX
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-slate-900 tracking-tight">
                Phố Xanh AI
              </div>
              <div className="text-[11px] text-slate-500 hidden sm:block">
                Nhà thầu số 5.0
              </div>
            </div>
          </button>

          {/* 5 Tab chính (ẩn trên mobile, không bao giờ tràn hàng) */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-1 lg:gap-1.5"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-2 px-3 lg:px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-sky-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Nút Quản lý (tách riêng quyền Admin / Tài liệu nội bộ) */}
          <button
            type="button"
            onClick={onOpenAdmin}
            className={`hidden md:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
              isAdmin
                ? "bg-slate-900 text-white border-slate-900 hover:bg-slate-800"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{isAdmin ? "Quản lý" : "Đăng nhập QL"}</span>
          </button>

          {/* Badge trạng thái gọn trên góc phải mobile */}
          <button
            type="button"
            onClick={onOpenAdmin}
            className={`md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              isAdmin
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{isAdmin ? "Quản lý" : "Khách"}</span>
          </button>
        </div>
      </header>

      {/* ===== MOBILE BOTTOM NAVIGATION BAR ===== */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom)] no-print"
      >
        <div className="grid grid-cols-5 h-16">
          {mobilePrimaryTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                  isActive ? "text-sky-600" : "text-slate-500"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[68px]">
                  {tab.id === "create" ? "Tạo hồ sơ" : tab.label}
                </span>
              </button>
            );
          })}

          {/* Nút Thêm mở Quy trình & Quản lý */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              mobileMenuOpen || isOverflowTabActive
                ? "text-sky-600"
                : "text-slate-500"
            }`}
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
            <span>Thêm</span>
          </button>
        </div>
      </nav>

      {/* ===== MOBILE MENU SHEET (cho Quy trình & Quản lý) ===== */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-30 no-print">
          <div
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="absolute bottom-16 inset-x-0 bg-white rounded-t-2xl border-t border-slate-200 p-4 space-y-2 shadow-xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => handleSelectTab("process")}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium ${
                activeTab === "process"
                  ? "bg-sky-50 text-sky-700"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <ClipboardList className="w-5 h-5" />
              <span>Quy trình thi công & thiết kế</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenAdmin?.();
              }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ShieldCheck className="w-5 h-5" />
              <span>
                {isAdmin
                  ? "Tài liệu nội bộ & Quản lý hệ thống"
                  : "Đăng nhập Chế độ quản lý"}
              </span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
