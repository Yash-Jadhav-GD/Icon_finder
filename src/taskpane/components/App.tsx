import * as React from "react";
import { useState, useEffect, useMemo, useDeferredValue, useRef, useCallback } from "react";
import { Input, Spinner, TabList, Tab, Text, Tooltip, Button } from "@fluentui/react-components";
import { Search24Regular, Wand24Regular, Info16Regular } from "@fluentui/react-icons";
import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import { IconData, SuggestionState, AppProps, ShapeData } from "./types";
import { useStyles } from "./App.styles";
import { initSemanticSearch, executeScoredSemanticSearch, ScoredIcon } from "./semantic-search";
import { executeHybridKeywordSearch, mergeHybridResults } from "./hybrid-search";
import { sanitizeIconPath, isValidShapeData, passesSourceFilter } from "../utils/iconFilter";
import { useToast } from "../hooks/useToast";
import { SuggestionPanel } from "./SuggestionPanel";
import { IconGrid } from "./IconGrid";

const App: React.FC<AppProps> = (_props) => {
  const styles = useStyles();
  const [allIcons, setAllIcons] = useState<IconData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [, setIsModelLoading] = useState(false);
  const [, setSemanticFallback] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const [sourceFilter, setSourceFilter] = useState("both");
  const { toastMessage, toastVisible, showToast } = useToast(2000);

  const [suggestions, setSuggestions] = useState<SuggestionState[]>([]);
  const [noSuggestionsFound, setNoSuggestionsFound] = useState(false);
  const [miniSearch, setMiniSearch] = useState<MiniSearch | null>(null);

  const fetchAbortRef = useRef<AbortController | null>(null);
  const selectionReqRef = useRef(0);

  // Initialize MiniSearch engine async with cleanup
  useEffect(() => {
    if (allIcons.length === 0) return;
    const timer = setTimeout(() => {
      const searcher = new MiniSearch({
        idField: "file",
        fields: ["label", "aliases", "subCategory", "tags"],
        storeFields: ["id", "file", "label", "aliases", "subCategory", "tags", "source"],
        processTerm: (term) => stemmer(term.toLowerCase()),
        searchOptions: {
          boost: { label: 6, aliases: 3.5, subCategory: 2.5, tags: 2 },
          weights: { fuzzy: 0.4, prefix: 0.85 },
          fuzzy: false,
          prefix: (term: string) => term.length >= 3,
          processTerm: (term: string) => stemmer(term.toLowerCase()),
        },
      });
      searcher.addAll(allIcons);
      setMiniSearch(searcher);
    }, 50);
    return () => clearTimeout(timer);
  }, [allIcons]);

  const fetchIcons = useCallback(() => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    setLoading(true);
    setLoadError(false);
    fetch("assets/icons.json", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load icon database");
        return res.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        const validIcons = Array.isArray(data)
          ? data.filter((ic: IconData) => sanitizeIconPath(ic?.file) !== null)
          : [];
        setAllIcons(validIcons);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        console.error("Boot error:", err);
        setLoadError(true);
        setLoading(false);
        showToast("Network error: Could not load icons.", 3000);
      });
  }, [showToast]);

  useEffect(() => {
    console.log("GEP Icon Finder Version: v3.3.1-v2 (Hybrid + 3rd-Party Filter)");
    fetchIcons();
    return () => fetchAbortRef.current?.abort();
  }, [fetchIcons]);

  const executeSearch = useCallback(
    (rawQuery: string, customFilter?: (result: any) => boolean): IconData[] => {
      return executeHybridKeywordSearch(rawQuery, miniSearch, sourceFilter, customFilter).map((m) => m.icon);
    },
    [miniSearch, sourceFilter]
  );

  const processSelection = useCallback(
    async (shapes: ShapeData[]) => {
      if (!allIcons || allIcons.length === 0) return;
      if (!shapes || !Array.isArray(shapes)) return;

      const reqId = ++selectionReqRef.current;
      setIsModelLoading(true);
      let semanticReady = false;
      try {
        await initSemanticSearch();
        semanticReady = true;
        setSemanticFallback(false);
      } catch (err) {
        console.error("Semantic model load failed, falling back to keyword search", err);
        setSemanticFallback(true);
      }
      if (reqId !== selectionReqRef.current) return;
      setIsModelLoading(false);

      const newSuggestions: SuggestionState[] = [];
      const isGep = (icon: IconData) => !icon.source || icon.source !== "external";

      for (const shape of shapes) {
        const fullText = (shape?.text || "").replace(/\n/g, " ").trim();
        if (fullText.length === 0) continue;

        let matchedIcons: IconData[] = [];
        const kwMatches = executeHybridKeywordSearch(fullText, miniSearch, "gep");
        if (semanticReady) {
          // Pass full allIcons + filterFn so vector indices always align with icons.json
          const semMatches = await executeScoredSemanticSearch(fullText, allIcons, 100, 0.16, 0.32, isGep);
          if (reqId !== selectionReqRef.current) return;
          matchedIcons = mergeHybridResults(kwMatches, semMatches, "gep").slice(0, 100);
        } else {
          if (kwMatches.length > 0) {
            matchedIcons = kwMatches.map((m) => m.icon).slice(0, 100);
          } else {
            const cleanText = fullText.substring(0, 50).toLowerCase();
            const searchTerms = cleanText.split(/\s+/).filter((t: string) => t.length > 3 || t === "ai");
            if (searchTerms.length > 0) {
              matchedIcons = executeSearch(searchTerms.join(" "), (res: any) => !res.source || res.source !== "external").slice(0, 100);
            }
          }
        }

        newSuggestions.push({
          shapeId: shape.shapeId,
          text: fullText.substring(0, 60) + (fullText.length > 60 ? "..." : ""),
          topIcons: matchedIcons.slice(0, 10),
          selectedIcon: matchedIcons.length > 0 ? matchedIcons[0] : null,
          allMatchedIcons: matchedIcons,
          pageIndex: 0,
        });
      }

      if (reqId !== selectionReqRef.current) return;
      if (newSuggestions.length === 0) {
        setSuggestions([]);
        setNoSuggestionsFound(true);
      } else {
        setNoSuggestionsFound(false);
        setSuggestions(newSuggestions);
      }
    },
    [allIcons, miniSearch, executeSearch]
  );

  useEffect(() => {
    const handleMessage = (event: any) => {
      try {
        let data = event.data;
        if (typeof data === "string") {
          data = JSON.parse(data);
        }
        if (data && data.action === "selectionData" && Array.isArray(data.shapes)) {
          const validShapes = data.shapes.filter(isValidShapeData);
          processSelection(validShapes);
        } else if (data && data.action === "insertAck") {
          showToast("✓ Icon added to slide!");
        }
      } catch (e) {
        console.error("Failed to parse message from host", e);
      }
    };

    const webview = (window as any).chrome?.webview;
    if (webview) {
      webview.addEventListener("message", handleMessage);
    }
    return () => {
      if (webview) {
        webview.removeEventListener("message", handleMessage);
      }
    };
  }, [processSelection, showToast]);

  const requestSelection = useCallback(() => {
    const webview = (window as any).chrome?.webview;
    if (webview) {
      webview.postMessage(JSON.stringify({ action: "getSelection" }));
    } else {
      showToast("Auto match only works inside PowerPoint.");
    }
  }, [showToast]);

  const confirmAndInsert = useCallback(async () => {
    try {
      const fetchPromises = suggestions.map(async (sugg) => {
        const safeFile = sanitizeIconPath(sugg.selectedIcon?.file);
        if (safeFile) {
          const response = await fetch(`assets/icons/${safeFile}`);
          if (response.ok) {
            const svgText = await response.text();
            return { shapeId: sugg.shapeId, svg: svgText };
          }
        }
        return null;
      });
      const resolved = await Promise.all(fetchPromises);
      const batchItems = resolved.filter((item): item is { shapeId: number; svg: string } => item !== null);

      const webview = (window as any).chrome?.webview;
      if (batchItems.length > 0 && webview) {
        webview.postMessage(JSON.stringify({ action: "insertBatch", items: batchItems }));
        showToast(`✓ Inserted ${batchItems.length} icons!`);
        setSuggestions([]);
      } else if (!webview) {
        showToast("Batch insert only works inside PowerPoint.");
      } else {
        showToast("No icons selected to insert.");
      }
    } catch (err) {
      console.error("Batch insert failed", err);
      showToast("Failed to insert selected icons.");
    }
  }, [suggestions, showToast]);

  const handleInsert = useCallback(
    async (icon: IconData) => {
      try {
        const safeFile = sanitizeIconPath(icon.file);
        if (!safeFile) throw new Error("Invalid icon path");
        const response = await fetch(`assets/icons/${safeFile}`);
        if (!response.ok) throw new Error("Failed to fetch SVG");
        const svgText = await response.text();

        const webview = (window as any).chrome?.webview;
        if (webview) {
          webview.postMessage(svgText);
          showToast("✓ Icon sent to PowerPoint");
          return;
        }

        if (typeof Office !== "undefined" && Office.context && Office.context.document) {
          showToast("Using Office.js");
          Office.context.document.setSelectedDataAsync(
            svgText,
            { coercionType: Office.CoercionType.XmlSvg },
            async (asyncResult) => {
              if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                try {
                  await navigator.clipboard.writeText(svgText);
                  showToast("✓ Copied to clipboard");
                } catch {
                  showToast("Failed to insert or copy icon");
                }
              } else {
                showToast("✓ Icon added to slide");
              }
            }
          );
          return;
        }

        await navigator.clipboard.writeText(svgText);
        showToast("✓ Copied to clipboard");
      } catch (err) {
        showToast("Failed to insert icon");
        console.error("Failed to fetch or insert", err);
      }
    },
    [showToast]
  );

  const handleRefreshSuggestion = useCallback((index: number) => {
    setSuggestions((prev) => {
      const newSuggs = [...prev];
      const sugg = newSuggs[index];
      if (!sugg) return prev;

      let nextPageIndex = sugg.pageIndex + 1;
      if (nextPageIndex * 10 >= sugg.allMatchedIcons.length) {
        nextPageIndex = 0;
      }
      const newTopMatches = sugg.allMatchedIcons.slice(nextPageIndex * 10, nextPageIndex * 10 + 10);
      newSuggs[index] = {
        ...sugg,
        pageIndex: nextPageIndex,
        topIcons: newTopMatches,
        selectedIcon: newTopMatches.length > 0 ? newTopMatches[0] : null,
      };
      return newSuggs;
    });
  }, []);

  const handleSelectSuggestionIcon = useCallback((index: number, icon: IconData) => {
    setSuggestions((prev) => {
      const newSuggs = [...prev];
      if (!newSuggs[index]) return prev;
      newSuggs[index] = { ...newSuggs[index], selectedIcon: icon };
      return newSuggs;
    });
  }, []);

  const handleCancelSuggestions = useCallback(() => setSuggestions([]), []);

  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [semanticIcons, setSemanticIcons] = useState<ScoredIcon[]>([]);

  useEffect(() => {
    initSemanticSearch().catch((e: any) => console.error("Silent semantic load failed", e));
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(query);
    }, 300);
    return () => clearTimeout(handler);
  }, [query]);

  useEffect(() => {
    if (debouncedQuery.trim() === "") {
      setSemanticIcons([]);
      return;
    }

    let isActive = true;
    executeScoredSemanticSearch(debouncedQuery, allIcons, 150, 0.22)
      .then((res) => {
        if (isActive) setSemanticIcons(res);
      })
      .catch(() => {
        // Fallback to keyword results silently
      });

    return () => {
      isActive = false;
    };
  }, [debouncedQuery, allIcons]);

  const filteredIcons = useMemo(() => {
    if (!allIcons.length) return [];

    let filtered: IconData[] = [];
    if (deferredQuery.trim() === "") {
      filtered = [...allIcons];
    } else {
      const keywordMatches = executeHybridKeywordSearch(deferredQuery, miniSearch, sourceFilter);
      filtered = mergeHybridResults(keywordMatches, semanticIcons, sourceFilter);
    }

    return filtered.filter((icon) => passesSourceFilter(icon, sourceFilter)).slice(0, 300);
  }, [deferredQuery, semanticIcons, sourceFilter, allIcons, miniSearch]);

  const gepIcons = useMemo(
    () => filteredIcons.filter((i) => !i.source || i.source !== "external"),
    [filteredIcons]
  );
  const extIcons = useMemo(
    () => filteredIcons.filter((i) => i.source === "external"),
    [filteredIcons]
  );

  if (loading) {
    return (
      <div className={styles.root} style={{ alignItems: "center", justifyContent: "center" }}>
        <Spinner label="Loading icons..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={styles.root} style={{ alignItems: "center", justifyContent: "center" }}>
        <Text weight="semibold" size={400} style={{ marginBottom: "8px" }}>
          Couldn't load icons
        </Text>
        <Text style={{ marginBottom: "16px", textAlign: "center", color: "#605e5c" }}>
          Please check your network connection and try again.
        </Text>
        <Button onClick={fetchIcons} appearance="primary">
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className={styles.root} data-version="v3.3.1-v2">
      <Text size={500} weight="semibold" style={{ marginBottom: "2px" }}>
        GEP Icon Library
      </Text>
      <Text size={200} style={{ color: "#a0aeb2", marginTop: "-14px", marginBottom: "8px" }}>
        Developed and managed by SD Design Team
      </Text>

      <TabList selectedValue={sourceFilter} onTabSelect={(_e, data) => setSourceFilter(data.value as string)}>
        <Tab value="both">All</Tab>
        <Tab value="gep">GEP Minimal</Tab>
        <Tab value="external">3rd-Party</Tab>
      </TabList>

      <Input
        className={styles.searchBox}
        placeholder="Search for action or icon..."
        contentBefore={<Search24Regular />}
        value={query}
        onChange={(_e, data) => setQuery(data.value)}
      />

      <div className={styles.suggestRow}>
        <Button icon={<Wand24Regular />} appearance="secondary" onClick={requestSelection}>
          Suggest Icons
        </Button>
        <Tooltip
          content="Select one or more shapes with text in PowerPoint, then click this button to get AI-powered icon suggestions."
          relationship="label"
        >
          <Info16Regular style={{ color: "#605e5c", cursor: "help" }} />
        </Tooltip>
      </div>

      {noSuggestionsFound && (
        <div className={styles.suggestionStrip} style={{ textAlign: "center", padding: "20px 16px" }}>
          <Text weight="semibold" block style={{ marginBottom: "8px" }}>
            No suggestions found
          </Text>
          <Text style={{ color: "#605e5c", fontSize: "12px", marginBottom: "12px" }} block>
            We couldn't match any icons to your selected text.
          </Text>
          <Button appearance="secondary" size="small" onClick={() => setNoSuggestionsFound(false)}>
            Dismiss
          </Button>
        </div>
      )}

      <SuggestionPanel
        suggestions={suggestions}
        styles={styles}
        onRefresh={handleRefreshSuggestion}
        onSelectIcon={handleSelectSuggestionIcon}
        onCancel={handleCancelSuggestions}
        onConfirm={confirmAndInsert}
      />

      <IconGrid
        filteredIcons={filteredIcons}
        gepIcons={gepIcons}
        extIcons={extIcons}
        sourceFilter={sourceFilter}
        loading={loading}
        loadError={loadError}
        styles={styles}
        onInsert={handleInsert}
      />

      <div className={`${styles.toast} ${toastVisible ? styles.toastVisible : ""}`}>{toastMessage}</div>
    </div>
  );
};

export default App;
