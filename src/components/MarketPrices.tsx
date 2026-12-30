import React, { useState } from 'react';
import { Loader2, RefreshCw, MapPin, Home, DollarSign, TrendingUp, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const VIETNAM_PROVINCES = ["Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Cần Thơ", "Bình Dương", "Đồng Nai", "Long An", "Bà Rịa - Vũng Tàu", "Khác"];
const BUILDING_TYPES = ["Nhà phố", "Biệt thự", "Nhà cấp 4", "Căn hộ chung cư", "Văn phòng", "Khác"];

export const MarketPrices = () => {
  const [location, setLocation] = useState("TP. Hồ Chí Minh");
  const [buildingType, setBuildingType] = useState("Nhà phố");
  const [isLoading, setIsLoading] = useState(false);
  const [prices, setPrices] = useState<any>(null);

  const fetchPrices = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/gemini/market-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location, buildingType }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Có lỗi xảy ra khi cập nhật đơn giá thị trường.");
      }

      setPrices(data);
    } catch (error: any) {
      console.error("Error fetching market prices:", error);
      alert(error?.message || "Có lỗi xảy ra khi cập nhật đơn giá thị trường.");
    } finally {
      setIsLoading(false);
    }
  };

  const formatPrice = (price: number) => {
    if (!price) return "Đang cập nhật...";
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price) + " / m²";
  };

  return (
    <div className="max-w-5xl mx-auto animate-in fade-in duration-500">
      <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200 mb-8">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <h2 className="text-2xl font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
              <TrendingUp className="text-sky-600" /> Cập nhật đơn giá thị trường
            </h2>
            <p className="text-slate-500 mt-1">Tra cứu nhanh đơn giá thiết kế, thi công, vật tư theo khu vực (Dữ liệu ước tính từ AI)</p>
          </div>
          
          <button 
            onClick={fetchPrices}
            disabled={isLoading}
            className="flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white px-5 py-2.5 rounded-xl font-bold transition-all disabled:opacity-70"
          >
            {isLoading ? <Loader2 size={18} className="animate-spin" /> : <RefreshCw size={18} />}
            {isLoading ? 'Đang cập nhật...' : 'Cập nhật giá mới'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 bg-slate-50 p-6 rounded-xl border border-slate-100">
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
              <MapPin size={16} className="text-sky-500" /> Khu vực
            </label>
            <div className="relative">
              <select
                className="w-full appearance-none p-3 pr-10 border border-slate-200 rounded-xl bg-white text-sm text-slate-900 focus:border-sky-600 focus:ring-2 focus:ring-sky-100 outline-none cursor-pointer"
                value={location}
                onChange={e => setLocation(e.target.value)}
              >
                {VIETNAM_PROVINCES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              <ChevronDown className="pointer-events-none w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
              <Home size={16} className="text-sky-500" /> Loại hình công trình
            </label>
            <div className="relative">
              <select
                className="w-full appearance-none p-3 pr-10 border border-slate-200 rounded-xl bg-white text-sm text-slate-900 focus:border-sky-600 focus:ring-2 focus:ring-sky-100 outline-none cursor-pointer"
                value={buildingType}
                onChange={e => setBuildingType(e.target.value)}
              >
                {BUILDING_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              <ChevronDown className="pointer-events-none w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>
        </div>

        <AnimatePresence mode="wait">
        {prices ? (
          <motion.div 
            key="prices"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.5 }}
            className="space-y-6"
          >
            <div className="bg-slate-50 p-6 sm:p-8 rounded-xl border border-slate-200">
              <h3 className="font-bold text-slate-800 mb-6 flex items-center justify-center gap-2 text-lg uppercase tracking-wide">
                <DollarSign size={20} className="text-emerald-600" /> Đơn giá Xây nhà Trọn gói (Chìa khóa trao tay)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between items-center text-center hover:border-sky-200 transition-colors"
                >
                  <div className="text-slate-500 text-sm font-bold uppercase mb-2">Mức Trung bình</div>
                  <div className="text-2xl font-bold text-slate-800">{formatPrice(prices.turnkeyAverage)}</div>
                </motion.div>
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 }}
                  className="bg-sky-50 p-6 rounded-xl border border-sky-300 shadow-md flex flex-col justify-between items-center text-center transform md:-translate-y-2 relative"
                >
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-sky-600 text-white px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap shadow-sm">Phổ biến</div>
                  <div className="text-sky-700 text-sm font-bold uppercase mb-2 mt-2">Mức Khá</div>
                  <div className="text-3xl font-black text-sky-700">{formatPrice(prices.turnkeyGood)}</div>
                </motion.div>
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 }}
                  className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between items-center text-center hover:border-amber-200 transition-colors"
                >
                  <div className="text-slate-500 text-sm font-bold uppercase mb-2">Mức Tốt (Cao cấp)</div>
                  <div className="text-2xl font-bold text-slate-800">{formatPrice(prices.turnkeyExcellent)}</div>
                </motion.div>
              </div>
            </div>

            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="flex items-start gap-3 bg-amber-50 p-4 rounded-xl border border-amber-200 text-amber-800 text-sm">
              <div className="mt-0.5">💡</div>
              <div>
                <strong>Xu hướng:</strong> {prices.trend}<br/>
                <strong>Ghi chú:</strong> {prices.notes}
              </div>
            </motion.div>
          </motion.div>
        ) : (!isLoading && (
          <motion.div 
            key="empty"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="text-center py-12 bg-slate-50 rounded-xl border border-slate-200 border-dashed"
          >
            <TrendingUp size={48} className="mx-auto text-slate-300 mb-4" />
            <p className="text-slate-500">Nhấn "Cập nhật giá mới" để xem đơn giá thị trường hiện tại.</p>
          </motion.div>
        ))}
        </AnimatePresence>
      </div>
    </div>
  );
};
