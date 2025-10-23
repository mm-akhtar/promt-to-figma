// Show the plugin UI
figma.showUI(__html__, { width: 400, height: 300 });

// Listen for messages from the UI
figma.ui.onmessage = async function(msg) {
  if (msg.type === "generate-design") {
    const prompt = msg.prompt;

    try {
      // Call Next.js API (make sure your dev server is running)
      const res = await fetch("http://localhost:4200/api/generate-design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt })
      });

      const design = await res.json();
      await renderDesign(design);

      figma.ui.postMessage({ type: "done", message: "Design created!" });
    } catch (err) {
      console.error(err);
      figma.ui.postMessage({ type: "error", message: "Failed to generate design. 2ed" });
    }
  }
};

// // Helper function to render design JSON
// function renderDesign(design) {
//   const elements = Array.isArray(design) ? design : design.elements;
//   if (!elements) return;

//   elements.forEach(function(el) {
//     if (el.type === "RECTANGLE") {
//       const rect = figma.createRectangle();
//       rect.x = el.x || 0;
//       rect.y = el.y || 0;
//       rect.resize(el.width || 100, el.height || 100);

//       if (el.fills && el.fills[0] && el.fills[0].color) {
//         const c = el.fills[0].color;
//         rect.fills = [{
//           type: "SOLID",
//           color: {
//             r: (c.r !== undefined ? c.r : 0),
//             g: (c.g !== undefined ? c.g : 0),
//             b: (c.b !== undefined ? c.b : 0)
//           }
//         }];
//       } else {
//         rect.fills = [{ type: "SOLID", color: { r: 0.8, g: 0.8, b: 0.8 } }];
//       }

//       figma.currentPage.appendChild(rect);

//     } else if (el.type === "TEXT") {
//       const text = figma.createText();
//       text.characters = el.characters || el.content || "Text";
//       text.x = el.x || 0;
//       text.y = el.y || 0;
//       figma.currentPage.appendChild(text);
//     }
//   });
// }


// Robust function to render design JSON in Figma
async function renderDesign(design) {
  const elements = Array.isArray(design) ? design : design.elements;
  if (!elements) {
    console.error("No elements found in design");
    return;
  }

  console.log(`Starting render of ${elements.length} elements...`);

  // Collect all fonts that need to be loaded
  const fontsToLoad = new Set();
  elements.forEach(el => {
    if (el.type === "TEXT") {
      if (el.fontName) {
        // Modern format: fontName object
        fontsToLoad.add(JSON.stringify(el.fontName));
      } else if (el.fontFamily) {
        // Legacy format: fontFamily string
        fontsToLoad.add(JSON.stringify({
          family: el.fontFamily,
          style: el.fontStyle || "Regular"
        }));
      } else {
        // Default font
        fontsToLoad.add(JSON.stringify({ family: "Inter", style: "Regular" }));
      }
    }
  });

  // Load all required fonts
  console.log(`Loading ${fontsToLoad.size} fonts...`);
  for (const fontStr of fontsToLoad) {
    const font = JSON.parse(fontStr);
    try {
      await figma.loadFontAsync(font);
      console.log(`✓ Loaded: ${font.family} ${font.style}`);
    } catch (e) {
      console.warn(`✗ Could not load font ${font.family} ${font.style}, trying default...`);
      try {
        await figma.loadFontAsync({ family: "Inter", style: "Regular" });
        console.log("✓ Loaded fallback: Inter Regular");
      } catch (e2) {
        console.error("✗ Could not load fallback font");
      }
    }
  }

  const createdNodes = {};

  // Create all nodes
  for (const el of elements) {
    try {
      const node = await createNode(el);
      if (node) {
        createdNodes[el.id] = node;
        figma.currentPage.appendChild(node);
        console.log(`✓ Created: ${el.name || el.id}`);
      }
    } catch (error) {
      console.error(`✗ Error creating node ${el.id}:`, error);
    }
  }

  console.log(`Render complete! Created ${Object.keys(createdNodes).length} nodes.`);
  return createdNodes;
}

// Create individual node based on type
async function createNode(el) {
  let node;

  switch (el.type) {
    case "RECTANGLE":
      node = figma.createRectangle();
      break;
    case "ELLIPSE":
      node = figma.createEllipse();
      break;
    case "LINE":
      node = figma.createLine();
      break;
    case "POLYGON":
      node = figma.createPolygon();
      break;
    case "STAR":
      node = figma.createStar();
      break;
    case "VECTOR":
      node = figma.createVector();
      break;
    case "TEXT":
      node = figma.createText();
      break;
    case "FRAME":
      node = figma.createFrame();
      break;
    case "COMPONENT":
      node = figma.createComponent();
      break;
    case "GROUP":
      node = figma.createGroup();
      break;
    default:
      console.warn(`Unsupported node type: ${el.type}`);
      return null;
  }

  // Apply common properties
  applyCommonProperties(node, el);

  // Apply type-specific properties
  if (el.type === "TEXT") {
    await applyTextProperties(node, el);
  } else if (["RECTANGLE", "ELLIPSE", "POLYGON", "STAR", "VECTOR", "FRAME", "COMPONENT"].includes(el.type)) {
    applyShapeProperties(node, el);
  }

  return node;
}

// Apply properties common to all nodes
function applyCommonProperties(node, el) {
  // Basic properties
  if (el.name) node.name = el.name;
  if (el.x !== undefined) node.x = el.x;
  if (el.y !== undefined) node.y = el.y;
  
  // Resize (skip for TEXT as it has different sizing logic)
  if (el.width !== undefined && el.height !== undefined && el.type !== "TEXT") {
    try {
      node.resize(el.width, el.height);
    } catch (e) {
      console.warn(`Could not resize node ${el.id}:`, e);
    }
  }

  // Visibility
  if (el.visible !== undefined) node.visible = el.visible;

  // Opacity
  if (el.opacity !== undefined) node.opacity = el.opacity;

  // Blend mode
  if (el.blendMode) node.blendMode = el.blendMode;

  // Rotation
  if (el.rotation !== undefined) node.rotation = el.rotation;

  // Layout properties (for FRAME and COMPONENT)
  if (node.type === "FRAME" || node.type === "COMPONENT") {
    applyLayoutProperties(node, el);
  }

  // Constraints
  if (el.constraints) {
    node.constraints = el.constraints;
  }

  // Effects (shadows, blur, etc.)
  if (el.effects) {
    node.effects = el.effects;
  }
}

// Apply shape-specific properties
function applyShapeProperties(node, el) {
  // Fills
  if (el.fills) {
    node.fills = el.fills;
  } else if (el.fill) {
    node.fills = [el.fill];
  }

  // Strokes
  if (el.strokes) {
    node.strokes = el.strokes;
  }

  if (el.strokeWeight !== undefined) {
    node.strokeWeight = el.strokeWeight;
  }

  if (el.strokeAlign) {
    node.strokeAlign = el.strokeAlign;
  }

  if (el.strokeCap) {
    node.strokeCap = el.strokeCap;
  }

  if (el.strokeJoin) {
    node.strokeJoin = el.strokeJoin;
  }

  if (el.dashPattern) {
    node.dashPattern = el.dashPattern;
  }

  // Corner radius
  if (el.cornerRadius !== undefined) {
    node.cornerRadius = el.cornerRadius;
  }

  if (el.topLeftRadius !== undefined) node.topLeftRadius = el.topLeftRadius;
  if (el.topRightRadius !== undefined) node.topRightRadius = el.topRightRadius;
  if (el.bottomLeftRadius !== undefined) node.bottomLeftRadius = el.bottomLeftRadius;
  if (el.bottomRightRadius !== undefined) node.bottomRightRadius = el.bottomRightRadius;

  // Specific shape properties
  if (el.type === "POLYGON" && el.pointCount !== undefined) {
    node.pointCount = el.pointCount;
  }

  if (el.type === "STAR") {
    if (el.pointCount !== undefined) node.pointCount = el.pointCount;
    if (el.innerRadius !== undefined) node.innerRadius = el.innerRadius;
  }

  // Arc properties for ELLIPSE
  if (el.type === "ELLIPSE" && el.arcData) {
    node.arcData = el.arcData;
  }
}

// Apply text-specific properties
async function applyTextProperties(node, el) {
  // CRITICAL: Load font BEFORE setting any text properties
  let fontToUse = { family: "Inter", style: "Regular" };
  
  if (el.fontName) {
    fontToUse = el.fontName;
  } else if (el.fontFamily) {
    fontToUse = {
      family: el.fontFamily,
      style: el.fontStyle || "Regular"
    };
  }

  // Handle fontWeight if provided
  if (el.fontWeight !== undefined && !el.fontName) {
    const weightToStyle = {
      100: "Thin",
      200: "Extra Light",
      300: "Light",
      400: "Regular",
      500: "Medium",
      600: "Semi Bold",
      700: "Bold",
      800: "Extra Bold",
      900: "Black"
    };
    fontToUse.style = weightToStyle[el.fontWeight] || "Regular";
  }

  // Load the font
  try {
    await figma.loadFontAsync(fontToUse);
    node.fontName = fontToUse;
  } catch (e) {
    console.warn(`Font load failed for ${fontToUse.family} ${fontToUse.style}, using Inter Regular`);
    try {
      await figma.loadFontAsync({ family: "Inter", style: "Regular" });
      node.fontName = { family: "Inter", style: "Regular" };
    } catch (e2) {
      console.error("Could not load fallback font");
      return; // Cannot proceed without a font
    }
  }

  // NOW set the text content (after font is loaded)
  const textContent = el.characters || el.content || el.text || "";
  if (textContent) {
    try {
      node.characters = textContent;
    } catch (e) {
      console.error(`Could not set characters "${textContent}":`, e);
    }
  }

  // Set font size
  if (el.fontSize !== undefined) {
    node.fontSize = el.fontSize;
  }

  // Text alignment
  if (el.textAlignHorizontal) {
    node.textAlignHorizontal = el.textAlignHorizontal;
  }

  if (el.textAlignVertical) {
    node.textAlignVertical = el.textAlignVertical;
  }

  // Text case
  if (el.textCase) {
    node.textCase = el.textCase;
  }

  // Text decoration
  if (el.textDecoration) {
    node.textDecoration = el.textDecoration;
  }

  // Letter spacing
  if (el.letterSpacing !== undefined) {
    node.letterSpacing = el.letterSpacing;
  }

  // Line height
  if (el.lineHeight !== undefined) {
    node.lineHeight = el.lineHeight;
  }

  // Paragraph spacing
  if (el.paragraphSpacing !== undefined) {
    node.paragraphSpacing = el.paragraphSpacing;
  }

  // Paragraph indent
  if (el.paragraphIndent !== undefined) {
    node.paragraphIndent = el.paragraphIndent;
  }

  // Text auto resize
  if (el.textAutoResize) {
    node.textAutoResize = el.textAutoResize;
  }

  // Fills for text
  if (el.fills) {
    node.fills = el.fills;
  }

  // Resize text node if dimensions specified
  if (el.width !== undefined && el.height !== undefined) {
    node.textAutoResize = "NONE";
    try {
      node.resize(el.width, el.height);
    } catch (e) {
      console.warn(`Could not resize text node ${el.id}`);
    }
  }
}

// Apply layout properties for frames
function applyLayoutProperties(node, el) {
  // Background for frames
  if (el.backgrounds) {
    node.backgrounds = el.backgrounds;
  } else if (el.fills) {
    node.backgrounds = el.fills;
  }

  // Auto layout
  if (el.layoutMode) {
    node.layoutMode = el.layoutMode;
  }

  if (el.primaryAxisSizingMode) {
    node.primaryAxisSizingMode = el.primaryAxisSizingMode;
  }

  if (el.counterAxisSizingMode) {
    node.counterAxisSizingMode = el.counterAxisSizingMode;
  }

  if (el.primaryAxisAlignItems) {
    node.primaryAxisAlignItems = el.primaryAxisAlignItems;
  }

  if (el.counterAxisAlignItems) {
    node.counterAxisAlignItems = el.counterAxisAlignItems;
  }

  if (el.paddingLeft !== undefined) node.paddingLeft = el.paddingLeft;
  if (el.paddingRight !== undefined) node.paddingRight = el.paddingRight;
  if (el.paddingTop !== undefined) node.paddingTop = el.paddingTop;
  if (el.paddingBottom !== undefined) node.paddingBottom = el.paddingBottom;

  if (el.itemSpacing !== undefined) {
    node.itemSpacing = el.itemSpacing;
  }

  // Clipping
  if (el.clipsContent !== undefined) {
    node.clipsContent = el.clipsContent;
  }

  // Grid styles
  if (el.layoutGrids) {
    node.layoutGrids = el.layoutGrids;
  }
}