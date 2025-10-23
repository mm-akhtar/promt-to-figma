// Show plugin UI
figma.showUI(__html__, { width: 400, height: 300 });

figma.ui.onmessage = async (msg) => {
    if (msg.type === "generate-design") {
        const prompt = msg.prompt;

        try {
            // Call Next.js API
            const res = await fetch("http://localhost:3000/api/generate-design", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ prompt })
            });

            const design = await res.json();
            renderDesign(design);
            figma.ui.postMessage({ type: "done", message: "Design created!" });
        } catch (err) {
            console.error(err);
            figma.ui.postMessage({ type: "error", message: "Failed to generate design." });
        }
    }
};

// Helper to render design JSON
function renderDesign(design: any) {
    if (!design.elements) return;

    for (const el of design.elements) {
        if (el.type === "rectangle") {
            const rect = figma.createRectangle();
            rect.x = el.x || 0;
            rect.y = el.y || 0;
            rect.resize(el.width || 100, el.height || 100);
            rect.fills = [{ type: "SOLID", color: hexToRgb(el.color || "#CCCCCC") }];
            figma.currentPage.appendChild(rect);
        } else if (el.type === "text") {
            const text = figma.createText();
            text.characters = el.content || "Text";
            text.x = el.x || 0;
            text.y = el.y || 0;
            figma.currentPage.appendChild(text);
        }
    }
}

// Hex to RGB helper
function hexToRgb(hex: string) {
    const bigint = parseInt(hex.replace("#", ""), 16);
    return {
        r: ((bigint >> 16) & 255) / 255,
        g: ((bigint >> 8) & 255) / 255,
        b: (bigint & 255) / 255
    };
}
