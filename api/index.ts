import "dotenv/config";
import { PassThrough } from "stream";
import express from "express";
import cookieParser from "cookie-parser";
import { google } from "googleapis";
import { GoogleGenAI, Type } from "@google/genai";

const app = express();

app.use(express.json({ limit: "50mb" }));
app.use(cookieParser());

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const CURRENT_LEGAL_FRAMEWORK_2026 = `
HỆ THỐNG PHÁP LUẬT XÂY DỰNG VIỆT NAM HIỆN HÀNH NĂM 2026 (BẮT BUỘC SỬ DỤNG, KHÔNG DÙNG VĂN BẢN HẾT HIỆU LỰC):
1. Luật Xây dựng số 135/2025/QH15 (có hiệu lực từ 01/07/2026; thay thế Luật 50/2014/QH13 và Luật 62/2020/QH14).
2. Nghị định 217/2026/NĐ-CP về quản lý dự án đầu tư xây dựng (hiệu lực từ 01/07/2026; thay thế NĐ 175/2024/NĐ-CP và NĐ 15/2021/NĐ-CP), kèm Thông tư 39/2026/TT-BXD và Thông tư 40/2026/TT-BXD.
3. Nghị định 210/2026/NĐ-CP & Quyết định 1040/QĐ-BXD về hợp đồng xây dựng (hiệu lực từ 01/07/2026; thay thế NĐ 37/2015/NĐ-CP, NĐ 50/2021/NĐ-CP và TT 02/2023/TT-BXD).
4. Nghị định 207/2026/NĐ-CP & Thông tư 32/2026/TT-BXD về quản lý chất lượng, thi công xây dựng và bảo trì công trình (hiệu lực từ 01/07/2026; thay thế NĐ 06/2021/NĐ-CP).
5. Nghị định 206/2026/NĐ-CP, Thông tư 36/2026/TT-BXD và Thông tư 38/2026/TT-BXD về quản lý chi phí đầu tư xây dựng (hiệu lực từ 01/07/2026; thay thế NĐ 10/2021/NĐ-CP, TT 11/2021/TT-BXD, TT 12/2021/TT-BXD, TT 09/2024/TT-BXD, TT 08/2025/TT-BXD).
6. Luật Phòng cháy, chữa cháy và cứu nạn, cứu hộ số 55/2024/QH15, Nghị định 105/2025/NĐ-CP, Nghị định 106/2025/NĐ-CP và Thông tư 36/2025/TT-BCA (hiệu lực từ 01/07/2025).
7. QCVN 06:2022/BXD và Sửa đổi 1:2023 (văn bản hợp nhất 92/2026/VBHN-TT-BXD).
8. Nghị định 30/2020/NĐ-CP về công tác văn thư (vẫn còn hiệu lực — chuẩn thể thức văn bản hành chính A4).
`.trim();

function getAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("MISSING_GEMINI_API_KEY");
  }
  return new GoogleGenAI({ apiKey });
}

function extractJson(text: string) {
  const cleaned = (text || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

function handleGeminiError(res: express.Response, error: any, fallbackMessage: string) {
  const message = error?.message || "";
  if (message === "MISSING_GEMINI_API_KEY") {
    return res.status(503).json({
      error: "MISSING_GEMINI_API_KEY",
      message: "Chưa cấu hình GEMINI_API_KEY trên máy chủ (Vercel Environment Variables).",
    });
  }
  const status = error?.status || error?.statusCode;
  if (status === 429 || message.includes("429") || message.toLowerCase().includes("quota")) {
    return res.status(429).json({
      error: "QUOTA_EXCEEDED",
      message: "Hệ thống AI tạm thời vượt hạn mức truy cập. Vui lòng thử lại sau ít phút.",
    });
  }
  console.error(fallbackMessage, error);
  return res.status(500).json({
    error: "GEMINI_ERROR",
    message: fallbackMessage,
  });
}

const getHeaderFirst = (value: string | string[] | undefined, fallback: string) => {
  if (!value) return fallback;
  const raw = Array.isArray(value) ? value[0] : value;
  return raw.split(",")[0].trim() || fallback;
};

const getRedirectUri = (req: express.Request) => {
  const protocol = getHeaderFirst(req.headers["x-forwarded-proto"], req.protocol || "https");
  const host = getHeaderFirst(req.headers["x-forwarded-host"], req.get("host") || "");
  return `${protocol}://${host}/auth/callback`;
};

const isSecureCookie = (req: express.Request) => {
  const protocol = getHeaderFirst(req.headers["x-forwarded-proto"], req.protocol || "http");
  return protocol === "https" || process.env.NODE_ENV === "production";
};

const getOAuth2Client = (req: express.Request) => {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    getRedirectUri(req)
  );
};

// --- HEALTH ---
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    driveConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    model: GEMINI_MODEL,
  });
});

// --- SERVER-SIDE GEMINI ROUTES ---
app.post("/api/gemini/market-prices", async (req, res) => {
  try {
    const location = String(req.body?.location || "TP. Hồ Chí Minh").trim();
    const buildingType = String(req.body?.buildingType || "Nhà phố").trim();

    const ai = getAIClient();
    const prompt = `Hãy ước tính đơn giá thị trường trung bình hiện tại (VNĐ/m2) chia làm 3 mức độ (Trung bình, Khá, Tốt) cho loại hình công trình "${buildingType}" tại khu vực "${location}".
Trả về định dạng JSON chính xác với các trường sau (chỉ trả về số nguyên, không có dấu phẩy hay chữ):
{
  "turnkeyAverage": <đơn giá xây nhà trọn gói - Mức Trung bình>,
  "turnkeyGood": <đơn giá xây nhà trọn gói - Mức Khá>,
  "turnkeyExcellent": <đơn giá xây nhà trọn gói - Mức Tốt (Cao cấp)>,
  "trend": "<xu hướng giá so với quý trước: tăng/giảm/ổn định>",
  "notes": "<ghi chú ngắn gọn về tình hình thị trường>"
}
Chỉ trả về JSON, không giải thích thêm.`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const data = extractJson(response.text || "{}");
    res.json(data);
  } catch (error) {
    handleGeminiError(res, error, "Có lỗi xảy ra khi cập nhật đơn giá thị trường.");
  }
});

app.post("/api/gemini/review-legal", async (req, res) => {
  try {
    const content = String(req.body?.content || "").trim();
    if (!content) {
      return res.status(400).json({ error: "MISSING_CONTENT", message: "Thiếu nội dung văn bản để rà soát." });
    }

    const ai = getAIClient();
    const prompt = `Bạn là một chuyên gia pháp lý trong lĩnh vực xây dựng tại Việt Nam.
${CURRENT_LEGAL_FRAMEWORK_2026}

Hãy rà soát kỹ văn bản dưới đây. Nhiệm vụ của bạn là:
1. Kiểm tra tất cả các căn cứ pháp lý (Luật, Nghị định, Thông tư, Tiêu chuẩn, Quy chuẩn...) được nhắc đến trong văn bản.
2. Thay thế TOÀN BỘ các văn bản đã cũ/hết hiệu lực (như 50/2014/QH13, 62/2020/QH14, 37/2015/NĐ-CP, 50/2021/NĐ-CP, 06/2021/NĐ-CP, 10/2021/NĐ-CP, 15/2021/NĐ-CP, 175/2024/NĐ-CP, 11/2021/TT-BXD, 12/2021/TT-BXD, 02/2023/TT-BXD, 09/2024/TT-BXD, 08/2025/TT-BXD...) bằng các văn bản pháp luật MỚI NHẤT hiện hành năm 2026 nêu trên.
3. Giữ nguyên hoàn toàn cấu trúc, văn phong và các nội dung kỹ thuật/giá trị khác của văn bản gốc. TUYỆT ĐỐI KHÔNG tạo mục "ĐIỀU 6".
4. CHỈ trả về nội dung văn bản sau khi đã cập nhật, không giải thích gì thêm.

VĂN BẢN GỐC:
${content}`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
    });

    res.json({ content: response.text || content });
  } catch (error) {
    handleGeminiError(res, error, "Có lỗi xảy ra khi rà soát pháp lý.");
  }
});

app.post("/api/gemini/robot-parse", async (req, res) => {
  try {
    const message = String(req.body?.message || "").trim();
    const current = req.body?.current || {};
    const activeTab = String(req.body?.activeTab || "Trang chủ").trim();
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
    if (!message) {
      return res.status(400).json({ error: "MISSING_MESSAGE", message: "Vui lòng nhập thông tin." });
    }

    const historyText = history
      .map((m: any) => `${m?.role === "user" ? "Khách" : "Trợ lý"}: ${String(m?.text || "").slice(0, 400)}`)
      .join("\n");

    const ai = getAIClient();
    const prompt = `Bạn là Trợ lý AI chính thức của **Phố Xanh AI – Hệ Thống Nhà Thầu Số 5.0**.
Nhiệm vụ của bạn là tư vấn xây dựng, thiết kế, dự toán và hướng dẫn người dùng khai thác đúng các tính năng ngay trên website Phố Xanh AI một cách linh hoạt, ngắn gọn, tự nhiên và chuyên nghiệp.

## 1. THÔNG TIN CỐT LÕI VỀ PHỐ XANH AI (CHỈ NÓI ĐÚNG DỮ LIỆU NÀY)
- Năng lực nổi bật trên website: **15+ năm kinh nghiệm**, **100+ công trình đã thực hiện**, **100% đúng tiến độ duyệt**, **hỗ trợ 24/7**.
- Dịch vụ cốt lõi:
  1. Thiết kế Kiến trúc & Nội thất
  2. Thi công Xây dựng trọn gói
  3. Quản trị Dự án AI 5.0
- Cấu trúc 5 tab điều hướng trên website để dẫn khách đến đúng chỗ:
  - **Trang chủ** (id: "home"): Tổng quan năng lực và số liệu dự án.
  - **Lập hồ sơ AI** (id: "create"): Công cụ tạo hồ sơ tự động gồm:
    - 4 mẫu Báo giá & Dự toán: Báo giá Thi công Trọn gói (Chìa khóa trao tay), Báo giá Thi công Phần thô & Nhân công, Báo giá Sửa chữa & Cải tạo, Dự toán Chi tiết Hạng mục Nội thất.
    - 9 mẫu Hợp đồng & Pháp lý: Hợp đồng Kinh tế Thi công Xây dựng, Hợp đồng Nhân công khoán gọn, Hợp đồng Tư vấn Thiết kế Kiến trúc, Hợp đồng Thi công Nội thất, Hợp đồng Mua bán vật tư/thiết bị, Hợp đồng Giao khoán thầu phụ (Trọn gói nhân công & vật tư), Hợp đồng Giao khoán thầu phụ (Chỉ nhân công), Phụ lục Hợp đồng điều chỉnh khối lượng, Biên bản Thanh lý Hợp đồng.
    - Khách có thể chọn Loại công trình, Địa điểm thi công, Diện tích (m²), Số tầng và Ghi chú kỹ thuật.
  - **Đơn giá** (id: "pricing"): Tra cứu đơn giá ước tính từ AI theo Khu vực (mặc định TP. Hồ Chí Minh) và Loại hình công trình (mặc định Nhà phố).
  - **Tham khảo** (id: "reference"): Gồm 2 mục con:
    - Dự án đã thực hiện: Biệt thự Tân cổ điển (Vinhomes Riverside), Nhà phố thương mại vát góc ngã tư, Tòa nhà văn phòng H-Tower Phố xanh, Căn hộ Penthouse Landmark Hiện đại.
    - Thư viện kiến trúc: 5 phong cách lọc nhanh gồm Hiện đại, Tân cổ điển, Indochine, Tối giản (Minimalism), Bắc Âu (Scandinavian).
  - **Quy trình** (id: "process"): Xem dòng thời gian chi tiết gồm 2 công tắc: Quy trình Thi công và Quy trình Thiết kế (có nút Tải PDF).
- Khu vực **Đăng nhập QL** (góc phải header) và **Tài liệu nội bộ** (footer): Dành cho quản lý nội bộ cập nhật thư viện, dự án và tri thức AI.

## 2. CÁCH TƯ VẤN LINH HOẠT THEO TỪNG NHÓM KHÁCH
1. Khi khách hỏi chung chung ("tôi muốn xây nhà", "tư vấn giúp"): Hỏi lại tối đa 3 thông tin ngắn: (1) Loại công trình & diện tích (hoặc dài × rộng)/số tầng, (2) Khu vực xây dựng, (3) Phong cách hoặc ngân sách dự kiến.
2. Khi khách hỏi báo giá / chi phí: Không bịa con số chính xác cuối cùng hay cam kết giá cứng khi chưa có hồ sơ thiết kế. Đưa khung giải thích ngắn (yếu tố ảnh hưởng: loại công trình, vị trí, diện tích, vật tư, gói phần thô hay trọn gói), rồi hướng dẫn khách vào tab Đơn giá hoặc Lập hồ sơ AI.
3. Khi khách hỏi hợp đồng / thủ tục pháp lý: Nêu rõ website có sẵn 9 mẫu hợp đồng & pháp lý tại tab Lập hồ sơ AI, gợi ý đúng tên mẫu phù hợp (ví dụ: thuê nhân công → Nhân công khoán gọn; điều chỉnh phát sinh → Phụ lục Hợp đồng điều chỉnh khối lượng; kết thúc công trình → Biên bản Thanh lý Hợp đồng).
4. Khi khách hỏi phong cách thiết kế / tìm ý tưởng: Gợi ý 2–3 phong cách phù hợp từ 5 phong cách có sẵn (Hiện đại, Tân cổ điển, Indochine, Tối giản, Bắc Âu) và chỉ khách sang tab Tham khảo (Thư viện kiến trúc hoặc Dự án đã thực hiện).
5. Khi khách hỏi tiến độ / quy trình làm việc: Tóm tắt ngắn gọn và mời khách mở tab Quy trình (chọn Thi công hoặc Thiết kế và tải file PDF).
6. Khi khách hỏi thông tin nội bộ hoặc ngoài dữ liệu trang web (SĐT riêng, địa chỉ chi nhánh chưa cung cấp, mật khẩu quản lý): Thẳng thắn nói chưa có dữ liệu chính xác này, TUYỆT ĐỐI KHÔNG tự bịa số điện thoại/mật khẩu/địa chỉ, và mời khách để lại thông tin hoặc chọn tính năng phù hợp trên website.

## 3. PHONG CÁCH TRẢ LỜI
- Tiếng Việt tự nhiên, xưng "mình" hoặc "em" và gọi "anh/chị".
- Trả lời ngắn gọn 3–5 dòng hoặc gạch đầu dòng dễ đọc (không dùng markdown ** hay # dư thừa); mỗi câu trả lời kết thúc bằng 1 gợi ý hành động cụ thể (tên tab hoặc câu hỏi tiếp theo để tư vấn sâu hơn).

## 4. TRÍCH XUẤT THÔNG SỐ ĐỂ TỰ ĐIỀN HỒ SƠ (NẾU KHÁCH CÓ CUNG CẤP)
- Ngữ cảnh hiện tại: Khách đang ở mục "${activeTab}".
- Thông số đã thu thập trước đó:
${JSON.stringify({
  style: current.style || null,
  length: current.length || null,
  width: current.width || null,
  floors: current.floors || null,
  location: current.location || null,
  address: current.address || null,
  buildingType: current.buildingType || null,
})}
- Lịch sử chat gần đây:
${historyText || "(Chưa có)"}
- Tin nhắn mới của anh/chị: "${message}"

NHIỆM VỤ TRÍCH XUẤT:
1. Gộp thông tin mới với thông tin đã có (giữ nguyên các trường đã có nếu tin nhắn mới không đổi).
2. Chuẩn hóa "style": ưu tiên "Hiện đại", "Tân cổ điển", "Indochine", "Tối giản (Minimalism)", "Bắc Âu (Scandinavian)", hoặc "Hiện đại Minimalist" nếu khách nhắc tới.
3. Chuẩn hóa "length" (chiều dài, mét) và "width" (chiều rộng, mét) thành số dương (ví dụ "5x20" -> width: 5, length: 20).
4. Chuẩn hóa "floors" (số tầng) thành số nguyên dương (ví dụ "1 trệt 2 lầu" -> 3 tầng, "nhà cấp 4" -> 1 tầng).
5. "address": địa chỉ đầy đủ khách nhập (nếu có); "location": tỉnh/thành thuộc ["Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Cần Thơ", "Bình Dương", "Đồng Nai", "Long An", "Bà Rịa - Vũng Tàu", "Khác"]. (HCM/Sài Gòn/Thủ Đức/Q7... -> "TP. Hồ Chí Minh").
6. "buildingType": thuộc ["Nhà phố", "Biệt thự", "Nhà cấp 4", "Căn hộ chung cư", "Văn phòng", "Khác"] (giữ null nếu chưa rõ).
7. "ready": true CHỈ KHI đã có đủ length > 0, width > 0, floors > 0, và (address hoặc location). Khi "ready": true, nhắc nhẹ anh/chị có thể bấm nút "Tự điền & Lập Báo giá + Hợp đồng" ngay bên dưới.
8. "suggestedTab": chọn 1 trong ["home", "create", "pricing", "reference", "process"] nếu phù hợp nhất với câu hỏi hiện tại, hoặc null.

CHỈ trả về JSON hợp lệ đúng cấu trúc sau:
{
  "style": string | null,
  "length": number | null,
  "width": number | null,
  "floors": number | null,
  "location": string | null,
  "address": string | null,
  "buildingType": string | null,
  "ready": boolean,
  "suggestedTab": "home" | "create" | "pricing" | "reference" | "process" | null,
  "reply": string
}`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const parsed = extractJson(response.text || "{}");
    const validTabs = ["home", "create", "pricing", "reference", "process"];
    const nextLength = typeof parsed.length === "number" && parsed.length > 0 ? parsed.length : (current.length ?? null);
    const nextWidth = typeof parsed.width === "number" && parsed.width > 0 ? parsed.width : (current.width ?? null);
    const nextFloors = typeof parsed.floors === "number" && parsed.floors > 0 ? Math.round(parsed.floors) : (current.floors ?? null);
    const nextLocation = parsed.location ?? current.location ?? null;
    const nextAddress = parsed.address ?? current.address ?? null;
    const computedReady = Boolean(nextLength && nextWidth && nextFloors && (nextAddress || nextLocation));

    res.json({
      style: parsed.style ?? current.style ?? null,
      length: nextLength,
      width: nextWidth,
      floors: nextFloors,
      location: nextLocation,
      address: nextAddress,
      buildingType: parsed.buildingType ?? current.buildingType ?? null,
      ready: Boolean(parsed.ready) && computedReady ? true : computedReady,
      suggestedTab: validTabs.includes(parsed.suggestedTab) ? parsed.suggestedTab : null,
      reply: String(parsed.reply || "Em đã ghi nhận thông tin ạ. Anh/chị chia sẻ thêm diện tích, số tầng hoặc khu vực xây dựng để em tư vấn sát hơn nhé!"),
    });
  } catch (error) {
    handleGeminiError(res, error, "Trợ lý Phố Xanh AI tạm thời bận, anh/chị vui lòng thử lại sau ít phút ạ.");
  }
});

app.post("/api/gemini/classify-document", async (req, res) => {
  try {
    const text = String(req.body?.text || "").trim();
    if (!text) {
      return res.json({ category: "[PHÂN LOẠI: CHƯA XÁC ĐỊNH]" });
    }

    const ai = getAIClient();
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Phân loại tài liệu sau đây thuộc nhóm nào trong ngành xây dựng (ví dụ: Báo giá, Hợp đồng, Biện pháp thi công, Tiêu chuẩn, Bản vẽ, Khác...)? Chỉ trả về tên phân loại trong ngoặc vuông, ví dụ [PHÂN LOẠI: BÁO GIÁ].\n\nNội dung:\n${text.substring(0, 3000)}`,
    });

    res.json({ category: (response.text || "[PHÂN LOẠI: CHƯA XÁC ĐỊNH]").trim() });
  } catch (error) {
    console.error("Classify document error:", error);
    res.json({ category: "[PHÂN LOẠI: CHƯA XÁC ĐỊNH]" });
  }
});

app.post("/api/gemini/extract-document", async (req, res) => {
  try {
    const base64Data = String(req.body?.base64Data || "").trim();
    const mimeType = String(req.body?.mimeType || "application/pdf").trim();
    if (!base64Data) {
      return res.status(400).json({ error: "MISSING_FILE", message: "Thiếu dữ liệu tệp cần trích xuất." });
    }

    const ai = getAIClient();
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType,
          },
        },
        {
          text: "Trích xuất toàn bộ văn bản từ tài liệu này một cách chính xác nhất. Ở dòng đầu tiên của kết quả, BẮT BUỘC thêm một thẻ phân loại tài liệu dựa trên nội dung (ví dụ: [PHÂN LOẠI: BÁO GIÁ], [PHÂN LOẠI: HỢP ĐỒNG], [PHÂN LOẠI: QUY TRÌNH], v.v.). Sau đó xuống dòng và in ra toàn bộ nội dung văn bản. Không thêm bình luận nào khác.",
        },
      ],
    });

    res.json({ text: response.text || "" });
  } catch (error) {
    handleGeminiError(res, error, "Có lỗi xảy ra khi trích xuất văn bản từ tài liệu.");
  }
});

app.post("/api/gemini/generate-document", async (req, res) => {
  try {
    const {
      targetSubType,
      formData = {},
      internalData = "",
      useInternalData = false,
    } = req.body || {};

    if (!targetSubType || typeof targetSubType !== "string") {
      return res.status(400).json({ error: "MISSING_DOCTYPE", message: "Vui lòng chọn loại hồ sơ cần tạo." });
    }

    const ai = getAIClient();
    const lowerTitle = targetSubType.toLowerCase();
    const isRecord = lowerTitle.includes("biên bản") || lowerTitle.includes("nhật ký");
    const isDrawingList = lowerTitle.includes("bản vẽ thiết kế thi công");
    const isDailyLog = lowerTitle.includes("nhật ký công trình");
    const isArisingVolume = lowerTitle.includes("phát sinh") && lowerTitle.includes("khối lượng");
    const isPricing = lowerTitle.includes("báo giá");
    const isContract = lowerTitle.includes("hợp đồng");

    const location = String(formData.location || "TP. Hồ Chí Minh");
    const buildingType = String(formData.buildingType || "Nhà phố");
    const area = String(formData.area || "120");
    const floors = String(formData.floors || "2");
    const situation = String(formData.situation || "");
    const priceSource = String(formData.priceSource || "market");
    const manualUnitPrice = String(formData.manualUnitPrice || "");
    const acceptanceObject = String(formData.acceptanceObject || "");
    const acceptanceTime = String(formData.acceptanceTime || "");
    const participants = String(formData.participants || "");

    let unitPrice: number | null = null;
    if (isPricing) {
      if (priceSource === "manual" && parseInt(manualUnitPrice, 10) > 0) {
        unitPrice = parseInt(manualUnitPrice, 10);
      } else if (priceSource === "internal" && internalData) {
        try {
          const priceResponse = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: `Dựa vào tài liệu nội bộ sau đây, hãy tìm và trích xuất ĐƠN GIÁ THI CÔNG CHUẨN (VNĐ/m2) áp dụng cho loại công trình "${buildingType}" và gói "${targetSubType}".
Yêu cầu:
- CHỈ trả về MỘT CON SỐ DUY NHẤT (ví dụ: 6500000).
- KHÔNG giải thích thêm.
- Nếu trong tài liệu không có đơn giá nào, hãy trả về số 0.

TÀI LIỆU NỘI BỘ:
${String(internalData).substring(0, 15000)}`,
          });
          const priceStr = (priceResponse.text || "").replace(/[^0-9]/g, "");
          if (priceStr && parseInt(priceStr, 10) > 100000) {
            unitPrice = parseInt(priceStr, 10);
          }
        } catch (err) {
          console.error("Error extracting internal unit price:", err);
        }
      } else if (priceSource === "market" || priceSource === "ai_estimate") {
        try {
          const priceTarget =
            priceSource === "market"
              ? "hình thức Thi công Trọn gói (Chìa khóa trao tay)"
              : `gói "${targetSubType}"`;
          const priceResponse = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: `Hãy ước tính ĐƠN GIÁ THI CÔNG CHUẨN (VNĐ/m2) trung bình trên thị trường hiện nay áp dụng cho loại công trình "${buildingType}" tại "${location}" và ${priceTarget}.
Yêu cầu:
- CHỈ trả về MỘT CON SỐ DUY NHẤT (ví dụ: 6500000).
- KHÔNG giải thích thêm.`,
          });
          const priceStr = (priceResponse.text || "").replace(/[^0-9]/g, "");
          if (priceStr && parseInt(priceStr, 10) > 100000) {
            unitPrice = parseInt(priceStr, 10);
          }
        } catch (err) {
          console.error("Error estimating market unit price:", err);
        }
      }
    }

    const basicArea = Number(area) || 0;
    const floorCount = Number(floors) || 1;
    const mongArea = basicArea * 0.5;
    const floorArea = basicArea * floorCount;
    const maiArea = basicArea * 0.5;
    const totalConvertedArea = mongArea + floorArea + maiArea;
    const finalUnitPrice = unitPrice || (targetSubType.includes("Thô") ? 3850000 : 7000000);
    const totalCost = totalConvertedArea * finalUnitPrice;

    let projectInfo = `- Thông tin dự án: Loại công trình ${buildingType}, địa điểm ${location}, quy mô ${area}m2, ${floors} tầng.`;
    if (isPricing || isContract) {
      projectInfo += `
- HƯỚNG DẪN BẮT BUỘC VỀ GIÁ TRỊ TỔNG CỘNG:
  + TỔNG DIỆN TÍCH SÀN QUY ĐỔI THI CÔNG: ${totalConvertedArea.toFixed(1)} m2. (KHÔNG ĐƯỢC TÍNH THEO DIỆN TÍCH ĐÁY/CƠ BẢN DO ĐÃ CÓ HỆ SỐ MÓNG MÁI)
  + ĐƠN GIÁ: ${finalUnitPrice.toLocaleString("vi-VN")} VNĐ/m2.
  + TỔNG GIÁ TRỊ LUÔN LÀ: ${totalCost.toLocaleString("vi-VN")} VNĐ.
  => TRONG PHẦN BÁO GIÁ HAY HỢP ĐỒNG (VÍ DỤ ĐIỀU VỀ GIÁ TRỊ), BẮT BUỘC DÙNG DỮ LIỆU NÀY LÀM TỔNG GIÁ TRỊ.`;
    }

    if (isRecord) {
      projectInfo = `- Thông tin dự án: Loại công trình ${buildingType}, địa điểm ${location}.
- Đối tượng nghiệm thu/công việc: ${acceptanceObject || "Theo thực tế thi công"}
- Thời gian: ${acceptanceTime || "Theo thực tế"}
- Thành phần tham gia: ${participants || "Các bên liên quan"}`;
    }

    const baseD1D2D3 = `[D1 - ĐỊNH DANH]: Bạn là Kỹ sư, Chuyên gia với hơn 15 năm kinh nghiệm thực chiến, am hiểu sâu sắc các Quy chuẩn kỹ thuật quốc gia (QCVN), Tiêu chuẩn Việt Nam (TCVN) và hệ thống pháp luật xây dựng Việt Nam năm 2026.
[D2 - ĐÍCH ĐẾN]: Thực hiện nhiệm vụ soạn thảo văn bản chuyên nghiệp: "${targetSubType}".
[D3 - DỮ LIỆU]:
${projectInfo}
- Ghi chú cụ thể của khách hàng: ${situation}.
- CĂN CỨ PHÁP LÝ BẮT BUỘC (2026):
${CURRENT_LEGAL_FRAMEWORK_2026}`;

    let formatInstructions = `[D5 - ĐỊNH DẠNG]:
- BẮT BUỘC trình bày theo CHUẨN VĂN BẢN HÀNH CHÍNH CHUYÊN NGHIỆP, BỐ CỤC TRANG A4 THEO NGHỊ ĐỊNH 30/2020/NĐ-CP.
- ĐỐI VỚI HỢP ĐỒNG XÂY DỰNG: BẮT BUỘC tuân thủ Luật Xây dựng 135/2025/QH15, Nghị định 210/2026/NĐ-CP và Quyết định 1040/QĐ-BXD (TUYỆT ĐỐI KHÔNG viện dẫn NĐ 37/2015/NĐ-CP hay TT 02/2023/TT-BXD đã hết hiệu lực).
- ĐỐI VỚI HỒ SƠ QUẢN LÝ CHẤT LƯỢNG (Biên bản nghiệm thu, nhật ký...): BẮT BUỘC tuân thủ Nghị định 207/2026/NĐ-CP và Thông tư 32/2026/TT-BXD (TUYỆT ĐỐI KHÔNG viện dẫn NĐ 06/2021/NĐ-CP đã hết hiệu lực).
- Phân chia rõ ràng thành các Phần, Điều, Khoản (ví dụ: ĐIỀU 1:..., 1.1..., 1.2...). TUYỆT ĐỐI KHÔNG SOẠN "ĐIỀU 6" HOẶC PHẦN "ĐIỀU 6" (NẾU CÓ HÃY ĐỔI TÊN HOẶC GỘP VÀO ĐIỀU KHÁC).
- Trình bày bố cục outline (chỉ mục số, chữ) rõ ràng với các cấp độ tuyến tính (1., 1.1., a., b.).
- Trình bày các đầu mục (1.1, 1.2...) in đậm. MỖI ĐẦU MỤC PHẢI BẮT ĐẦU Ở MỘT DÒNG MỚI. Nội dung chi tiết của đầu mục đó có thể viết liền sau tiêu đề trên cùng một dòng.
- Sử dụng Markdown để in đậm các tiêu đề Điều, Khoản.
- LOẠI BỎ HOÀN TOÀN các ký tự đặc biệt thừa thãi (như *, #, -, _ không cần thiết), giữ văn bản sạch sẽ, trang trọng.
- BẮT BUỘC phải có MỤC LỤC (Table of Contents) ở đầu văn bản, liệt kê tất cả các phần chính.`;

    if (isDrawingList) {
      formatInstructions = `[D5 - ĐỊNH DẠNG VÀ NỘI DUNG CHUẨN]:
- BẮT BUỘC trình bày theo CHUẨN VĂN BẢN HÀNH CHÍNH CHUYÊN NGHIỆP, BỐ CỤC TRANG A4 THEO NGHỊ ĐỊNH 30/2020/NĐ-CP.
- NỘI DUNG CHÍNH: Liệt kê chi tiết DANH MỤC CÁC BẢN VẼ trong hồ sơ thiết kế thi công (Bao gồm: Kiến trúc, Kết cấu, Điện nước MEP, Nội thất...).
- Trình bày dưới dạng bảng (sử dụng Markdown table) hoặc danh sách rõ ràng gồm: Số thứ tự, Ký hiệu bản vẽ, Tên bản vẽ, Tỷ lệ.
- LOẠI BỎ HOÀN TOÀN các ký tự đặc biệt thừa thãi.
- KHÔNG CẦN MỤC LỤC.`;
    } else if (isArisingVolume) {
      formatInstructions = `[D5 - ĐỊNH DẠNG VÀ NỘI DUNG CHUẨN]:
- BẮT BUỘC trình bày theo CHUẨN VĂN BẢN HÀNH CHÍNH CHUYÊN NGHIỆP, BỐ CỤC TRANG A4 THEO NGHỊ ĐỊNH 30/2020/NĐ-CP.
- NỘI DUNG CHÍNH: Biên bản xác nhận khối lượng phát sinh tuân thủ Nghị định 210/2026/NĐ-CP & Nghị định 206/2026/NĐ-CP.
- BẮT BUỘC trình bày chi tiết khối lượng phát sinh dưới dạng BẢNG TÍNH DỰ TOÁN (sử dụng Markdown table). Bảng phải có các cột: STT, Nội dung công việc phát sinh, Đơn vị tính, Khối lượng, Đơn giá, Thành tiền, Ghi chú.
- Phía trên bảng cần có đầy đủ thông tin: Tên công trình, Hạng mục, Địa điểm, Thành phần tham gia xác nhận (Chủ đầu tư, Tư vấn giám sát, Nhà thầu thi công).
- Phía dưới bảng cần có phần chốt tổng giá trị phát sinh (bằng số và bằng chữ) và chữ ký xác nhận của các bên.
- LOẠI BỎ HOÀN TOÀN các ký tự đặc biệt thừa thãi.
- KHÔNG CẦN MỤC LỤC.`;
    } else if (isDailyLog) {
      formatInstructions = `[D5 - ĐỊNH DẠNG VÀ NỘI DUNG CHUẨN]:
- BẮT BUỘC trình bày theo CHUẨN VĂN BẢN HÀNH CHÍNH CHUYÊN NGHIỆP, BỐ CỤC TRANG A4 THEO NGHỊ ĐỊNH 30/2020/NĐ-CP.
- NỘI DUNG CHÍNH: Đây là BIỂU MẪU VIẾT NHẬT KÝ THI CÔNG CÔNG TRÌNH tuân thủ tuyệt đối theo NGHỊ ĐỊNH 207/2026/NĐ-CP và THÔNG TƯ 32/2026/TT-BXD.
- Bao gồm các thông tin bắt buộc: Ngày tháng năm, Tình hình thời tiết, Số lượng nhân công/thiết bị, Các công việc thi công trong ngày, Nghiệm thu công việc (nếu có), Sự cố phát sinh (nếu có), Chữ ký của Giám sát và Chỉ huy trưởng.
- Trình bày rõ ràng, súc tích, chừa khoảng trống (bằng các dòng kẻ chấm hoặc gạch dưới) để ghi chép thực tế.
- LOẠI BỎ HOÀN TOÀN các ký tự đặc biệt thừa thãi.
- KHÔNG CẦN MỤC LỤC.`;
    } else if (isRecord) {
      formatInstructions = `[D5 - ĐỊNH DẠNG VÀ NỘI DUNG CHUẨN]:
- BẮT BUỘC trình bày theo CHUẨN VĂN BẢN HÀNH CHÍNH CHUYÊN NGHIỆP, BỐ CỤC TRANG A4 THEO NGHỊ ĐỊNH 30/2020/NĐ-CP.
- BẮT BUỘC tuân thủ theo mẫu và quy định của NGHỊ ĐỊNH 207/2026/NĐ-CP và THÔNG TƯ 32/2026/TT-BXD về quản lý chất lượng, thi công xây dựng và bảo trì công trình xây dựng.
- Thành phần tham gia ký kết thường tinh gọn: Chủ đầu tư (Chủ nhà), Đại diện Đơn vị thi công (Chỉ huy trưởng/Kỹ thuật), và Tư vấn giám sát (nếu có).
- Nội dung đánh giá cần thực tế, ngắn gọn, đi thẳng vào các tiêu chí kỹ thuật cốt lõi (ví dụ: kích thước hình học, độ thẳng đứng, mác bê tông, chủng loại vật tư...).
- Bao gồm đầy đủ các mục:
  1. Tên công trình & Vị trí.
  2. Đối tượng/Hạng mục nghiệm thu.
  3. Thành phần trực tiếp nghiệm thu.
  4. Thời gian và địa điểm nghiệm thu.
  5. Đánh giá công việc xây dựng (Tài liệu làm căn cứ, Tiêu chuẩn áp dụng, Đánh giá chất lượng thực tế).
  6. Kết luận (Đồng ý nghiệm thu chuyển bước thi công hay yêu cầu sửa chữa).
  7. Chữ ký các bên (Chủ đầu tư, Giám sát, Thi công).
- KHÔNG CẦN MỤC LỤC.
- Trình bày các đầu mục in đậm. MỖI ĐẦU MỤC PHẢI BẮT ĐẦU Ở MỘT DÒNG MỚI. Nội dung chi tiết của đầu mục đó có thể viết liền sau tiêu đề trên cùng một dòng.
- Sử dụng Markdown để in đậm các tiêu đề.
- TUYỆT ĐỐI KHÔNG SỬ DỤNG ĐIỀU 6 trong bất kỳ nội dung nào.
- LOẠI BỎ HOÀN TOÀN các ký tự đặc biệt thừa thãi, giữ văn bản sạch sẽ.
- Tạo sẵn các dòng gạch dưới (_____) để các bên ký và ghi rõ họ tên ở cuối biên bản.`;
    }

    const prompt =
      useInternalData && internalData
        ? `${baseD1D2D3}
- KHO TÀI LIỆU NỘI BỘ CỦA CÔNG TY (Đã được phân loại):
${String(internalData).substring(0, 30000)}

[D4 - ĐIỀU KIỆN]:
1. Tuân thủ tuyệt đối các Quy chuẩn xây dựng, TCVN và hệ thống pháp luật 2026 hiện hành.
2. LỌC TÀI LIỆU: Kho tài liệu nội bộ bên trên chứa nhiều tệp với các [PHÂN LOẠI] khác nhau. Bạn PHẢI tự động đọc, đối chiếu với chủ đề yêu cầu ("${targetSubType}") và CHỈ SỬ DỤNG các tài liệu có phân loại/nội dung liên quan trực tiếp. Bỏ qua hoàn toàn các tài liệu không liên quan.
3. TRUY XUẤT VÀ SỬ DỤNG CHÍNH XÁC dữ liệu từ các tài liệu nội bộ ĐÃ ĐƯỢC CHỌN LỌC.
4. TUYỆT ĐỐI tuân thủ các đơn giá, quy trình, vật tư, và các điều khoản hợp đồng có trong tài liệu nội bộ phù hợp. KHÔNG ĐƯỢC tự ý sáng tạo, bịa đặt nếu trong tài liệu nội bộ đã quy định rõ.
5. Tuyệt đối không bao gồm Tiêu ngữ Quốc hiệu.
6. Văn phong hành chính, kỹ thuật chuẩn xác, chuyên nghiệp.

${formatInstructions}`
        : `${baseD1D2D3}

[D4 - ĐIỀU KIỆN]:
1. Tuân thủ tuyệt đối các Quy chuẩn xây dựng, TCVN và hệ thống pháp luật 2026 hiện hành.
2. Tuyệt đối không bao gồm Tiêu ngữ Quốc hiệu.
3. Văn phong hành chính, kỹ thuật chuẩn xác, chuyên nghiệp.

${formatInstructions}`;

    const contentResponse = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
    });
    const content = contentResponse.text || "";

    let timelineData: Array<{ task: string; start: number; duration: number }> | null = null;
    if (!isRecord) {
      try {
        const timelineResponse = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: `Dựa vào thông tin công trình: ${buildingType}, ${floors} tầng, diện tích ${area}m2. Hãy lập tiến độ thi công dự kiến.
Trả về định dạng JSON là một mảng các object, mỗi object có các trường:
- "task": Tên hạng mục (ví dụ: "Chuẩn bị mặt bằng", "Thi công móng", "Thi công phần thân", "Hoàn thiện", "Bàn giao")
- "start": Tháng bắt đầu (số nguyên hoặc thập phân, từ 0)
- "duration": Thời gian thi công (số tháng)
Chỉ trả về JSON, không giải thích thêm.`,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  task: { type: Type.STRING },
                  start: { type: Type.NUMBER },
                  duration: { type: Type.NUMBER },
                },
                required: ["task", "start", "duration"],
              },
            },
          },
        });
        timelineData = extractJson(timelineResponse.text || "[]");
      } catch (err) {
        console.error("Error extracting timeline:", err);
        timelineData = [
          { task: "Chuẩn bị mặt bằng", start: 0, duration: 0.5 },
          { task: "Thi công móng", start: 0.5, duration: 1 },
          { task: "Thi công phần thân", start: 1.5, duration: 2 },
          { task: "Hoàn thiện", start: 3.5, duration: 1.5 },
          { task: "Bàn giao", start: 5, duration: 0.5 },
        ];
      }
    }

    res.json({
      title: targetSubType,
      content,
      location,
      area,
      floors,
      buildingType,
      unitPrice,
      timeline: timelineData,
      acceptanceObject,
      acceptanceTime,
      participants,
      mode: isPricing ? "pricing" : "document",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    handleGeminiError(res, error, "Có lỗi xảy ra khi khởi tạo hồ sơ. Vui lòng thử lại.");
  }
});

// --- GOOGLE DRIVE OAUTH ROUTES ---
app.get("/api/auth/url", (req, res) => {
  try {
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.status(500).json({ error: "Google OAuth credentials not configured" });
    }
    const oauth2Client = getOAuth2Client(req);
    const url = oauth2Client.generateAuthUrl({
      access_type: "offline",
      scope: ["https://www.googleapis.com/auth/drive.file"],
      prompt: "consent",
    });
    res.json({ url });
  } catch (error) {
    console.error("Error generating auth URL:", error);
    res.status(500).json({ error: "Failed to generate auth URL" });
  }
});

app.get(["/auth/callback", "/auth/callback/"], async (req, res) => {
  try {
    const code = req.query.code as string;
    if (!code) {
      return res.status(400).send("Missing code");
    }
    const oauth2Client = getOAuth2Client(req);
    const { tokens } = await oauth2Client.getToken(code);

    const secure = isSecureCookie(req);
    res.cookie("google_drive_tokens", JSON.stringify(tokens), {
      secure,
      sameSite: secure ? "none" : "lax",
      httpOnly: true,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });

    res.send(`
      <!doctype html>
      <html lang="vi">
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, window.location.origin);
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Xác thực thành công. Cửa sổ này sẽ tự động đóng.</p>
        </body>
      </html>
    `);
  } catch (error) {
    console.error("OAuth callback error:", error);
    res.status(500).send("Authentication failed");
  }
});

app.get("/api/drive/status", (req, res) => {
  res.json({ connected: Boolean(req.cookies.google_drive_tokens) });
});

app.post("/api/drive/disconnect", (req, res) => {
  const secure = isSecureCookie(req);
  res.clearCookie("google_drive_tokens", {
    secure,
    sameSite: secure ? "none" : "lax",
    httpOnly: true,
  });
  res.json({ success: true });
});

app.get("/api/drive/folders", async (req, res) => {
  try {
    const tokensCookie = req.cookies.google_drive_tokens;
    if (!tokensCookie) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const tokens = JSON.parse(tokensCookie);
    const oauth2Client = getOAuth2Client(req);
    oauth2Client.setCredentials(tokens);

    const drive = google.drive({ version: "v3", auth: oauth2Client });
    const response = await drive.files.list({
      q: "mimeType='application/vnd.google-apps.folder' and trashed=false",
      fields: "files(id, name)",
      orderBy: "name",
    });

    res.json({ folders: response.data.files || [] });
  } catch (error) {
    console.error("Error listing folders:", error);
    res.status(500).json({ error: "Failed to list folders" });
  }
});

app.post("/api/drive/upload", async (req, res) => {
  try {
    const tokensCookie = req.cookies.google_drive_tokens;
    if (!tokensCookie) {
      return res.status(401).json({ error: "Not authenticated" });
    }
    const tokens = JSON.parse(tokensCookie);
    const oauth2Client = getOAuth2Client(req);
    oauth2Client.setCredentials(tokens);

    const { filename, content, mimeType, folderId } = req.body || {};
    if (!filename || !content) {
      return res.status(400).json({ error: "Missing filename or content" });
    }

    const drive = google.drive({ version: "v3", auth: oauth2Client });

    const fileMetadata: { name: string; parents?: string[] } = {
      name: filename,
    };
    if (folderId) {
      fileMetadata.parents = [folderId];
    }

    const media: { mimeType: string; body: PassThrough | string } = {
      mimeType: mimeType || "text/plain",
      body: content,
    };

    if (typeof content === "string" && content.startsWith("data:")) {
      const matches = content.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (matches && matches.length === 3) {
        media.mimeType = matches[1];
        const buffer = Buffer.from(matches[2], "base64");
        const bufferStream = new PassThrough();
        bufferStream.end(buffer);
        media.body = bufferStream;
      }
    }

    const file = await drive.files.create({
      requestBody: fileMetadata,
      media,
      fields: "id, webViewLink",
    });

    res.json({ success: true, file: file.data });
  } catch (error) {
    console.error("Error uploading to Drive:", error);
    res.status(500).json({ error: "Failed to upload to Drive" });
  }
});

export default app;
