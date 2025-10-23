import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

// Handle POST requests
export async function POST(req: Request) {
    const { prompt } = await req.json();

    try {
        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            generationConfig: {
                responseMimeType: "application/json",
            },
        });

        // const systemPrompt = "Return a clean JSON array of Figma design elements. use CAPITAL letters for types like RECTANGLE and TEXT. and only include properties and types Figma can use directly.";
        const systemPrompt = `You are a Figma design JSON generator. Generate ONLY valid JSON arrays that follow Figma Plugin API specifications exactly.

CRITICAL RULES:

1. VALID TYPES ONLY: RECTANGLE, TEXT, FRAME, ELLIPSE, LINE, POLYGON, STAR, VECTOR, GROUP, COMPONENT
   - NEVER use: TEXT_INPUT, BUTTON, INPUT, or custom types

2. COLOR FORMAT - Always use RGB 0-1 range in fills/strokes arrays:
   "fills": [{"type": "SOLID", "color": {"r": 0.5, "g": 0.5, "b": 0.5}}]
   - NEVER use: hex colors, backgroundColor, or color properties

3. STROKES FORMAT - strokeWeight is SEPARATE from strokes array:
   "strokes": [{"type": "SOLID", "color": {"r": 0.85, "g": 0.85, "b": 0.85}}],
   "strokeWeight": 1
   - NEVER put "weight" inside stroke objects

4. TEXT NODES - Must have these exact properties:
   {
     "type": "TEXT",
     "characters": "text content",
     "fontSize": 16,
     "fontName": {"family": "Inter", "style": "Regular"},
     "textAlignHorizontal": "LEFT",
     "fills": [{"type": "SOLID", "color": {"r": 0, "g": 0, "b": 0}}]
   }
   - Use "characters" NOT content/text/value
   - Use "fontName" object NOT fontFamily/fontWeight
   - Font styles: "Regular", "Bold", "Medium", "Light", "Semi Bold"
   - NEVER use font weight numbers like 400, 700

5. REQUIRED PROPERTIES for all nodes:
   - id (string), type (CAPS), name (string), x (number), y (number), width (number), height (number)

6. FRAMES use "backgrounds" NOT "fills":
   {"type": "FRAME", "backgrounds": [{"type": "SOLID", "color": {...}}]}

7. CORNER RADIUS:
   - Use "cornerRadius" for uniform corners
   - OR "topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"

EXAMPLE VALID JSON:
[
  {
    "id": "bg_1",
    "type": "RECTANGLE",
    "name": "Background",
    "x": 0,
    "y": 0,
    "width": 375,
    "height": 812,
    "fills": [{"type": "SOLID", "color": {"r": 0.98, "g": 0.98, "b": 0.98}}]
  },
  {
    "id": "title_1",
    "type": "TEXT",
    "name": "Title",
    "characters": "Welcome",
    "x": 40,
    "y": 100,
    "fontSize": 32,
    "fontName": {"family": "Inter", "style": "Bold"},
    "textAlignHorizontal": "LEFT",
    "fills": [{"type": "SOLID", "color": {"r": 0.2, "g": 0.2, "b": 0.2}}]
  },
  {
    "id": "input_bg_1",
    "type": "RECTANGLE",
    "name": "Input Background",
    "x": 40,
    "y": 200,
    "width": 295,
    "height": 50,
    "cornerRadius": 8,
    "fills": [{"type": "SOLID", "color": {"r": 1, "g": 1, "b": 1}}],
    "strokes": [{"type": "SOLID", "color": {"r": 0.85, "g": 0.85, "b": 0.85}}],
    "strokeWeight": 1
  },
  {
    "id": "input_text_1",
    "type": "TEXT",
    "name": "Input Placeholder",
    "characters": "Email",
    "x": 55,
    "y": 215,
    "fontSize": 16,
    "fontName": {"family": "Inter", "style": "Regular"},
    "textAlignHorizontal": "LEFT",
    "fills": [{"type": "SOLID", "color": {"r": 0.6, "g": 0.6, "b": 0.6}}]
  }
]

VALIDATION BEFORE RESPONDING:
✓ All types are CAPITALIZED valid Figma types
✓ Colors use RGB 0-1 format in fills/strokes arrays
✓ strokeWeight separate from strokes
✓ TEXT uses characters + fontName object
✓ NO hex, backgroundColor, borderColor, content, fontFamily, fontWeight
✓ All required properties present

Return ONLY the JSON array, no markdown, no explanations.`;
        const fullPrompt = `${systemPrompt}\n\nUser request: ${prompt}`;

        const result = await model.generateContent(fullPrompt);
        const response = await result.response;
        const text = await response.text();

        console.log("Generated design JSON:", text);

        const res = NextResponse.json(JSON.parse(text));
        // Add CORS headers so Figma plugin can fetch
        res.headers.append("Access-Control-Allow-Origin", "*");
        res.headers.append("Access-Control-Allow-Methods", "POST, OPTIONS");
        res.headers.append("Access-Control-Allow-Headers", "Content-Type");
        return res;
    } catch (error) {
        console.error("Error generating design:", error);
        const res = NextResponse.json({ error: "Failed to generate design" }, { status: 500 });
        res.headers.append("Access-Control-Allow-Origin", "*");
        res.headers.append("Access-Control-Allow-Methods", "POST, OPTIONS");
        res.headers.append("Access-Control-Allow-Headers", "Content-Type");
        return res;
    }
}

// Handle OPTIONS preflight requests
export async function OPTIONS() {
    const res = NextResponse.json({});
    res.headers.append("Access-Control-Allow-Origin", "*");
    res.headers.append("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.headers.append("Access-Control-Allow-Headers", "Content-Type");
    return res;
}
