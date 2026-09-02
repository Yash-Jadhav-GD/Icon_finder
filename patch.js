const fs = require('fs');

let code = fs.readFileSync('src/taskpane/components/App.tsx', 'utf8');

// Add model state variables right after setQuery
code = code.replace(
    'const [query, setQuery] = useState("");',
    'const [query, setQuery] = useState("");\n  const [isModelLoading, setIsModelLoading] = useState(false);\n  const [semanticFallback, setSemanticFallback] = useState(false);'
);

// Replace processSelection
const oldProcessSelection = `  const processSelection = (shapes: ShapeData[]) => {
      if (!allIcons || allIcons.length === 0) return;
      if (!shapes || !Array.isArray(shapes)) return;
      
      const newSuggestions: SuggestionState[] = [];
      
      for (const shape of shapes) {
          let cleanText = (shape?.text || "").split('\\n')[0].trim().substring(0, 50).toLowerCase();
          if (cleanText.length === 0) continue;

          const searchTerms = cleanText.split(/\\s+/).filter((t: string) => t.length > 3 || t === 'ai');
          let matchedIcons: IconData[] = [];
          
          if (searchTerms.length > 0) {
              matchedIcons = executeSearch(searchTerms.join(" "), (res: any) => !res.source || res.source !== 'external');
          }
          
          const topMatches = matchedIcons.slice(0, 10);
          newSuggestions.push({
              shapeId: shape.shapeId,
              text: cleanText,
              topIcons: topMatches,
              selectedIcon: topMatches.length > 0 ? topMatches[0] : null,
              allMatchedIcons: matchedIcons,
              pageIndex: 0
          });
      }
      
      if (newSuggestions.length === 0) {
          setSuggestions([]);
          setNoSuggestionsFound(true);
      } else {
          setNoSuggestionsFound(false);
          setSuggestions(newSuggestions);
      }
  };`;

const newProcessSelection = `  const processSelection = async (shapes: ShapeData[]) => {
      if (!allIcons || allIcons.length === 0) return;
      if (!shapes || !Array.isArray(shapes)) return;
      
      setIsModelLoading(true);
      let semanticReady = false;
      try {
          await initSemanticSearch();
          semanticReady = true;
          setSemanticFallback(false);
      } catch (err) {
          console.error("Semantic model load failed, falling back to keyword search", err);
          setSemanticFallback(true);
          // Small toast to notify user
      }
      setIsModelLoading(false);

      const newSuggestions: SuggestionState[] = [];
      
      for (const shape of shapes) {
          // Do NOT truncate the text for semantic matching! We want full sentences.
          const fullText = (shape?.text || "").replace(/\\n/g, ' ').trim();
          if (fullText.length === 0) continue;

          let matchedIcons: IconData[] = [];
          if (semanticReady) {
              // Extract just GEP icons for semantic search
              const gepIcons = allIcons.filter(icon => !icon.source || icon.source !== 'external');
              matchedIcons = await executeSemanticSearch(fullText, gepIcons, 10);
          } else {
              // Keyword fallback (truncated logic from before)
              const cleanText = fullText.substring(0, 50).toLowerCase();
              const searchTerms = cleanText.split(/\\s+/).filter((t: string) => t.length > 3 || t === 'ai');
              if (searchTerms.length > 0) {
                  matchedIcons = executeSearch(searchTerms.join(" "), (res: any) => !res.source || res.source !== 'external').slice(0, 10);
              }
          }
          
          newSuggestions.push({
              shapeId: shape.shapeId,
              text: fullText.substring(0, 60) + (fullText.length > 60 ? '...' : ''), // Display truncated
              topIcons: matchedIcons,
              selectedIcon: matchedIcons.length > 0 ? matchedIcons[0] : null,
              allMatchedIcons: matchedIcons,
              pageIndex: 0
          });
      }
      
      if (newSuggestions.length === 0) {
          setSuggestions([]);
          setNoSuggestionsFound(true);
      } else {
          setNoSuggestionsFound(false);
          setSuggestions(newSuggestions);
      }
  };`;

code = code.replace(oldProcessSelection, newProcessSelection);

// Add loading UI state near the top of the toolbar/header
const UI_OLD = `<div className={styles.header}>
          <div className={styles.searchBoxContainer}>`;
const UI_NEW = `<div className={styles.header}>
          {isModelLoading && (
            <div style={{ padding: '8px', backgroundColor: '#fff4ce', color: '#333', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Spinner size="extra-tiny" /> Loading AI model (first time only)...
            </div>
          )}
          {semanticFallback && (
            <div style={{ padding: '8px', backgroundColor: '#fde7e9', color: '#a4262c', fontSize: '12px' }}>
              Offline AI model unavailable. Running in reduced-accuracy mode.
            </div>
          )}
          <div className={styles.searchBoxContainer}>`;

code = code.replace(UI_OLD, UI_NEW);

fs.writeFileSync('src/taskpane/components/App.tsx', code);
console.log("App.tsx successfully patched.");
