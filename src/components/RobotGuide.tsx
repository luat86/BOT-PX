import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bot,
  X,
  Send,
  Loader2,
  Sparkles,
  RotateCcw,
  FileText,
  CheckCircle2,
  HelpCircle,
  GripHorizontal,
} from 'lucide-react';

export interface RobotCollectedInfo {
  style: string | null;
  length: number | null;
  width: number | null;
  floors: number | null;
  location: string | null;
  address: string | null;
  buildingType: string | null;
}

interface ChatMessage {
  id: string;
  role: 'robot' | 'user';
  text: string;
}

interface RobotGuideProps {
  onComplete: (info: RobotCollectedInfo) => Promise<void> | void;
  isGenerating: boolean;
}

const INITIAL_INFO: RobotCollectedInfo = {
  style: null,
  length: null,
  width: null,
  floors: null,
  location: null,
  address: null,
  buildingType: 'Nhà phố',
};

const GREETING_TEXT =
  'Xin Chào Quý Khách! Bạn đang muốn xây nhà kiểu Hiện đại Minimalist hay Tân cổ điển? Vui lòng cho tôi biết chiều dài (m), chiều rộng (m), số tầng và địa chỉ xây dựng. Tôi sẽ báo giá kèm theo hợp đồng cụ thể!';

const GUIDE_TEXT = `Hướng dẫn nhanh 4 bước khởi tạo hồ sơ:
1. Nhấn "Tạo hồ sơ mới" ở thanh menu trên.
2. Chọn loại Báo giá hoặc Hợp đồng ở cột bên trái.
3. Điền loại công trình, địa điểm, diện tích, số tầng (hoặc để tôi tự điền giúp bạn!).
4. Bấm "Tạo Hồ Sơ Mới", sau đó có thể Rà soát Pháp lý 2026 và Lưu File PDF A4.`;

export const RobotGuide: React.FC<RobotGuideProps> = ({ onComplete, isGenerating }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showBubble, setShowBubble] = useState(true);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [info, setInfo] = useState<RobotCollectedInfo>(INITIAL_INFO);
  const [isReady, setIsReady] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'greeting', role: 'robot', text: GREETING_TEXT },
  ]);

  const draggingRef = useRef(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending, isOpen]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!isOpen) setShowBubble(true);
    }, 800);
    return () => clearTimeout(timer);
  }, [isOpen]);

  const handleToggleOpen = () => {
    if (draggingRef.current) return;
    setIsOpen(prev => {
      const next = !prev;
      if (next) setShowBubble(false);
      return next;
    });
  };

  const handleReset = () => {
    setInfo(INITIAL_INFO);
    setIsReady(false);
    setInput('');
    setMessages([{ id: `greeting-${Date.now()}`, role: 'robot', text: GREETING_TEXT }]);
  };

  const handleShowGuide = () => {
    setMessages(prev => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: 'Hướng dẫn các bước khởi tạo hồ sơ' },
      { id: `r-${Date.now() + 1}`, role: 'robot', text: GUIDE_TEXT },
    ]);
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || isSending || isGenerating) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages(prev => [...prev, userMsg]);
    if (!textOverride) setInput('');
    setIsSending(true);

    try {
      const response = await fetch('/api/gemini/robot-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, current: info }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Không thể xử lý yêu cầu.');
      }

      const nextInfo: RobotCollectedInfo = {
        style: data.style ?? info.style,
        length: data.length ?? info.length,
        width: data.width ?? info.width,
        floors: data.floors ?? info.floors,
        location: data.location ?? info.location,
        address: data.address ?? info.address,
        buildingType: data.buildingType ?? info.buildingType ?? 'Nhà phố',
      };

      const computedReady =
        Boolean(data.ready) ||
        Boolean(
          nextInfo.length &&
            nextInfo.width &&
            nextInfo.floors &&
            (nextInfo.address || nextInfo.location)
        );

      setInfo(nextInfo);
      setIsReady(computedReady);

      setMessages(prev => [
        ...prev,
        {
          id: `r-${Date.now()}`,
          role: 'robot',
          text:
            data.reply ||
            (computedReady
              ? 'Tôi đã ghi nhận đầy đủ thông tin! Quý Khách nhấn nút bên dưới để tôi lập Báo giá và Hợp đồng cụ thể.'
              : 'Tôi đã ghi nhận. Quý Khách vui lòng bổ sung thêm thông tin còn thiếu nhé!'),
        },
      ]);
    } catch (err: any) {
      setMessages(prev => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'robot',
          text: err?.message || 'Xin lỗi Quý Khách, hệ thống đang bận. Vui lòng thử lại sau giây lát.',
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleConfirmGenerate = async () => {
    if (!isReady || isGenerating) return;
    const finalInfo: RobotCollectedInfo = {
      ...info,
      style: info.style || 'Hiện đại Minimalist',
      buildingType: info.buildingType || 'Nhà phố',
      location: info.location || 'TP. Hồ Chí Minh',
    };
    setMessages(prev => [
      ...prev,
      {
        id: `gen-${Date.now()}`,
        role: 'robot',
        text: 'Đã điền thông tin vào hồ sơ! Đang tự động lập Báo giá thi công trọn gói kèm Hợp đồng kinh tế cho Quý Khách...',
      },
    ]);
    await onComplete(finalInfo);
    setMessages(prev => [
      ...prev,
      {
        id: `done-${Date.now()}`,
        role: 'robot',
        text: 'Hoàn tất! Quý Khách có thể chuyển giữa tab Báo giá và Hợp đồng ngay trên màn hình để xem, rà soát pháp lý 2026 và lưu file PDF A4.',
      },
    ]);
    setIsOpen(false);
  };

  const area = info.length && info.width ? Math.round(info.length * info.width) : null;

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-[60] no-print flex flex-col items-end gap-3 pointer-events-none">
      {/* Chat Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="robot-panel"
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.94 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-auto w-[calc(100vw-2.5rem)] max-w-[380px] bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[75vh]"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#0c4a6e] to-sky-600 text-white px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center relative">
                  <Bot size={22} className="text-sky-100" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-sky-700" />
                </div>
                <div>
                  <p className="font-black text-sm tracking-tight leading-none">Robot AI Phố Xanh</p>
                  <p className="text-[10px] text-sky-100 mt-1 flex items-center gap-1">
                    <Sparkles size={10} /> Tư vấn & lập báo giá + hợp đồng
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleReset}
                  className="p-2 rounded-xl hover:bg-white/15 transition-colors"
                  title="Bắt đầu lại"
                  aria-label="Bắt đầu lại cuộc trò chuyện"
                >
                  <RotateCcw size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-2 rounded-xl hover:bg-white/15 transition-colors"
                  title="Thu gọn"
                  aria-label="Thu gọn Robot AI"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Collected Summary Pills */}
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-100 flex flex-wrap gap-1.5 text-[10px] font-bold">
              <span className={`px-2 py-1 rounded-lg border ${info.style ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-white text-slate-400 border-slate-200'}`}>
                Kiểu: {info.style || '...'}
              </span>
              <span className={`px-2 py-1 rounded-lg border ${area ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-white text-slate-400 border-slate-200'}`}>
                {info.length && info.width ? `${info.length}×${info.width}m (${area}m²)` : 'Dài × Rộng: ...'}
              </span>
              <span className={`px-2 py-1 rounded-lg border ${info.floors ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-white text-slate-400 border-slate-200'}`}>
                {info.floors ? `${info.floors} tầng` : 'Số tầng: ...'}
              </span>
              <span className={`px-2 py-1 rounded-lg border max-w-full truncate ${info.address || info.location ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-white text-slate-400 border-slate-200'}`}>
                {info.address || info.location || 'Địa chỉ: ...'}
              </span>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50/40 min-h-[190px]">
              {messages.map(m => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-line shadow-sm ${
                      m.role === 'user'
                        ? 'bg-sky-600 text-white rounded-br-md'
                        : 'bg-white text-slate-700 border border-slate-200 rounded-bl-md'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {isSending && (
                <div className="flex justify-start">
                  <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-md bg-white border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin text-sky-600" />
                    Đang phân tích thông tin...
                  </div>
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>

            {/* Quick chips */}
            {!isReady && (
              <div className="px-3.5 py-2 bg-white border-t border-slate-100 flex flex-wrap gap-1.5">
                {!info.style && (
                  <>
                    <button
                      type="button"
                      onClick={() => sendMessage('Tôi muốn xây nhà kiểu Hiện đại Minimalist')}
                      className="text-[10px] font-bold px-2.5 py-1.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 hover:bg-sky-100 transition-colors"
                    >
                      Hiện đại Minimalist
                    </button>
                    <button
                      type="button"
                      onClick={() => sendMessage('Tôi muốn xây nhà kiểu Tân cổ điển')}
                      className="text-[10px] font-bold px-2.5 py-1.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-colors"
                    >
                      Tân cổ điển
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleShowGuide}
                  className="text-[10px] font-bold px-2.5 py-1.5 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors flex items-center gap-1"
                >
                  <HelpCircle size={11} /> Hướng dẫn
                </button>
              </div>
            )}

            {/* Generate CTA */}
            {isReady && (
              <div className="px-3.5 py-2.5 bg-emerald-50 border-t border-emerald-200">
                <button
                  type="button"
                  onClick={handleConfirmGenerate}
                  disabled={isGenerating}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-60"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      Đang lập Báo giá & Hợp đồng...
                    </>
                  ) : (
                    <>
                      <FileText size={15} />
                      Tự điền & Lập Báo giá + Hợp đồng
                    </>
                  )}
                </button>
                <p className="text-[10px] text-emerald-700 mt-1.5 flex items-center justify-center gap-1 font-medium">
                  <CheckCircle2 size={11} /> Tự động điền hồ sơ & chuẩn pháp lý 2026
                </p>
              </div>
            )}

            {/* Input */}
            <form
              onSubmit={e => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3 bg-white border-t border-slate-100 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                disabled={isSending || isGenerating}
                placeholder="VD: Minimalist, dài 15m, rộng 5m, 3 tầng, TP.HCM..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
              />
              <button
                type="submit"
                disabled={!input.trim() || isSending || isGenerating}
                className="w-10 h-10 rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-center shrink-0 transition-all disabled:opacity-40"
                aria-label="Gửi tin nhắn"
              >
                <Send size={15} />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Draggable Floating Robot Launcher + Nudge Bubble */}
      <motion.div
        drag
        dragMomentum={false}
        onDragStart={() => {
          draggingRef.current = true;
        }}
        onDragEnd={() => {
          setTimeout(() => {
            draggingRef.current = false;
          }, 80);
        }}
        className="pointer-events-auto flex items-end gap-2.5 cursor-grab active:cursor-grabbing select-none touch-none"
      >
        <AnimatePresence>
          {showBubble && !isOpen && (
            <motion.div
              initial={{ opacity: 0, x: 10, scale: 0.92 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 8, scale: 0.92 }}
              className="relative max-w-[235px] bg-white border border-sky-200 shadow-xl rounded-2xl rounded-br-sm px-3.5 py-2.5 text-[11px] text-slate-700 leading-snug"
            >
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setShowBubble(false);
                }}
                className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-slate-700 text-white flex items-center justify-center hover:bg-slate-900"
                aria-label="Đóng lời chào"
              >
                <X size={11} />
              </button>
              <p className="font-bold text-sky-700 mb-0.5">Xin Chào Quý Khách!</p>
              <p className="text-slate-600">
                Bạn muốn xây nhà <span className="font-semibold">Minimalist</span> hay <span className="font-semibold">Tân cổ điển</span>? Chạm vào tôi để nhận báo giá & hợp đồng!
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          type="button"
          onClick={handleToggleOpen}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.95 }}
          animate={isOpen ? { y: 0 } : { y: [0, -5, 0] }}
          transition={isOpen ? { duration: 0.2 } : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
          className="relative w-16 h-16 rounded-full bg-gradient-to-br from-sky-500 via-sky-600 to-[#0c4a6e] text-white shadow-2xl border-2 border-white ring-4 ring-sky-500/20 flex flex-col items-center justify-center"
          aria-label="Mở Robot AI tư vấn"
          title="Kéo để di chuyển • Chạm để mở Robot AI"
        >
          <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-white animate-pulse" />
          <Bot size={28} className="drop-shadow" />
          <GripHorizontal size={12} className="text-sky-200/80 -mt-0.5" />
        </motion.button>
      </motion.div>
    </div>
  );
};
