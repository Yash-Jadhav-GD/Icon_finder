import * as React from "react";
import { useState, useEffect, useMemo, useDeferredValue } from "react";
import { Input, Spinner, TabList, Tab, Text, Card, Tooltip, Button } from "@fluentui/react-components";
import { Search24Regular, Wand24Regular, Info16Regular, ArrowClockwise16Regular } from "@fluentui/react-icons";
import MiniSearch from "minisearch";
import { stemmer } from "stemmer";
import SYNONYM_CLUSTERS from "../synonyms.json";
import { IconData, SuggestionState, AppProps, ShapeData } from "./types";
import { useStyles } from "./App.styles";
import { initSemanticSearch, executeSemanticSearch } from "./semantic-search";


const App: React.FC<AppProps> = (_props) => {
  const styles = useStyles();
  const [allIcons, setAllIcons] = useState<IconData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [isModelLoading, setIsModelLoading] = useState(false);
  const [semanticFallback, setSemanticFallback] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const [sourceFilter, setSourceFilter] = useState('both');
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  
  const [suggestions, setSuggestions] = useState<SuggestionState[]>([]);
  const [noSuggestionsFound, setNoSuggestionsFound] = useState(false);

  // Initialize MiniSearch engine async to avoid blocking first paint
  const [miniSearch, setMiniSearch] = useState<MiniSearch | null>(null);
  
  useEffect(() => {
    if (allIcons.length > 0) {
      setTimeout(() => {
        const searcher = new MiniSearch({
          idField: 'file',
          fields: ['label', 'tags'], 
          storeFields: ['id', 'file', 'label', 'tags', 'source'], 
          processTerm: (term) => stemmer(term.toLowerCase()), 
          searchOptions: {
            boost: { label: 3, tags: 1 },
            weights: { fuzzy: 0.5, prefix: 0.8 },
            fuzzy: (term: string) => term.length > 3 ? 0.2 : false,
            prefix: (term: string) => term.length > 3,
            processTerm: (term: string) => stemmer(term.toLowerCase())
          }
        });
        searcher.addAll(allIcons);
        setMiniSearch(searcher);
      }, 50); // Small delay to let React render the grid first
    }
  }, [allIcons]);

  const fetchIcons = () => {
    setLoading(true);
    setLoadError(false);
    fetch(`assets/icons.json`)
      .then(res => {
          if (!res.ok) throw new Error("Failed to load icon database");
          return res.json();
      })
      .then(data => {
        setAllIcons(data);
        setLoading(false);
      })
      .catch(err => {
        console.error("Boot error:", err);
        setLoadError(true);
        setLoading(false);
        setToastMessage("Network error: Could not load icons.");
        setToastVisible(true);
        setTimeout(() => setToastVisible(false), 3000);
      });
  };

  useEffect(() => {
    // Secret version number for developer
    console.log("GEP Icon Finder Version: v3.2.0-Alpha (Phase 4 Engine)");
    fetchIcons();
  }, []); // Run once on mount

  useEffect(() => {
    const handleMessage = (event: any) => {
        try {
            let data = event.data;
            if (typeof data === 'string') {
                data = JSON.parse(data);
            }
            if (data && data.action === "selectionData") {
                processSelection(data.shapes);
            } else if (data && data.action === "insertAck") {
                setToastMessage("✓ Icon added to slide!");
                setToastVisible(true);
                setTimeout(() => setToastVisible(false), 2000);
            }
        } catch(e) {
            console.error("Failed to parse message from host", e);
        }
    };
    
    if ((window as any).chrome && (window as any).chrome.webview) {
        (window as any).chrome.webview.addEventListener('message', handleMessage);
    }
    
    return () => {
        if ((window as any).chrome && (window as any).chrome.webview) {
            (window as any).chrome.webview.removeEventListener('message', handleMessage);
        }
    };
  }, [allIcons, miniSearch]); // Dependency array ensures processSelection uses latest state

  
  const executeSearch = (rawQuery: string, customFilter?: (result: any) => boolean): IconData[] => {
      if (!miniSearch) return [];
      try {
          const parsedQuery = rawQuery.toLowerCase().trim().replace('artificial intelligence', 'ai');
          const searchTerms = parsedQuery.split(/\s+/).filter(t => t.length > 0);
          
          if (searchTerms.length === 0) return [];

          const queryObjects = searchTerms.map(term => {
              let expandedTerms = [term];
              if (term === 'ai') {
                  expandedTerms = ['ai', 'robot', 'bot', 'chatbot', 'chip', 'microchip', 'artificial', 'intelligence', '5g', 'brain'];
              } else {
                  for (const cluster of SYNONYM_CLUSTERS) {
                      // Fix 1-char expansion bug: add term.length >= 3 guard for startsWith
                      if (cluster.some(alias => alias === term || (alias.startsWith(term) && term.length >= 3))) {
                          expandedTerms = Array.from(new Set(expandedTerms.concat(cluster)));
                      }
                  }
              }
              return {
                  combineWith: 'OR',
                  queries: expandedTerms
              };
          });

          const results = miniSearch.search({
              combineWith: 'AND',
              queries: queryObjects as any,
              filter: customFilter || ((result) => sourceFilter === 'both' || result.source === sourceFilter)
          });

          // Dedup results based on label+tag signature
          const seenSignatures = new Set<string>();
          const dedupedResults: typeof results = [];
          for (const res of results) {
              const sig = `${res.label}||${(res.tags || []).join(',')}`;
              if (!seenSignatures.has(sig)) {
                  seenSignatures.add(sig);
                  dedupedResults.push(res);
              }
          }

          // Return items casting to IconData
          return dedupedResults.map(r => {
              const res = r as any;
              return {
                  id: res.id,
                  file: res.file,
                  label: res.label,
                  tags: res.tags,
                  source: res.source
              } as IconData;
          });
      } catch (e) {
          console.warn("Search engine error for query:", rawQuery, e);
          return [];
      }
  };

  const processSelection = async (shapes: ShapeData[]) => {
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
          const fullText = (shape?.text || "").replace(/\n/g, ' ').trim();
          if (fullText.length === 0) continue;

          let matchedIcons: IconData[] = [];
          if (semanticReady) {
              // Extract just GEP icons for semantic search
              const gepIcons = allIcons.filter(icon => !icon.source || icon.source !== 'external');
              matchedIcons = await executeSemanticSearch(fullText, gepIcons, 50);
          } else {
              // Keyword fallback (truncated logic from before)
              const cleanText = fullText.substring(0, 50).toLowerCase();
              const searchTerms = cleanText.split(/\s+/).filter((t: string) => t.length > 3 || t === 'ai');
              if (searchTerms.length > 0) {
                  matchedIcons = executeSearch(searchTerms.join(" "), (res: any) => !res.source || res.source !== 'external').slice(0, 50);
              }
          }
          
          newSuggestions.push({
              shapeId: shape.shapeId,
              text: fullText.substring(0, 60) + (fullText.length > 60 ? '...' : ''), // Display truncated
              topIcons: matchedIcons.slice(0, 10),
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
  };

  const requestSelection = () => {
      if ((window as any).chrome && (window as any).chrome.webview) {
          const msg = JSON.stringify({ action: "getSelection" });
          (window as any).chrome.webview.postMessage(msg);
      } else {
          setToastMessage("Auto match only works inside PowerPoint.");
          setToastVisible(true);
          setTimeout(() => setToastVisible(false), 2000);
      }
  };

  const confirmAndInsert = async () => {
      try {
          const fetchPromises = suggestions.map(async (sugg) => {
              if (sugg.selectedIcon) {
                  const response = await fetch(`assets/icons/${sugg.selectedIcon.file}`);
                  if (response.ok) {
                      const svgText = await response.text();
                      return { shapeId: sugg.shapeId, svg: svgText };
                  }
              }
              return null;
          });
          const resolved = await Promise.all(fetchPromises);
          const batchItems = resolved.filter(item => item !== null);
          
          if (batchItems.length > 0 && (window as any).chrome && (window as any).chrome.webview) {
              const msg = JSON.stringify({
                  action: "insertBatch",
                  items: batchItems
              });
              (window as any).chrome.webview.postMessage(msg);
              setToastMessage(`✓ Inserted ${batchItems.length} icons!`);
              setToastVisible(true);
              setTimeout(() => setToastVisible(false), 2000);
          }
          
          setSuggestions([]);
      } catch (err) {
          console.error("Batch insert failed", err);
      }
  };

  const handleInsert = async (icon: IconData) => {
    try {
        const response = await fetch(`assets/icons/${icon.file}`);
        if (!response.ok) throw new Error("Failed to fetch SVG");
        const svgText = await response.text();
        
        if ((window as any).chrome && (window as any).chrome.webview) {
            (window as any).chrome.webview.postMessage(svgText);
            setToastMessage("✓ Icon sent to PowerPoint");
            setToastVisible(true);
            setTimeout(() => setToastVisible(false), 2000);
            return;
        }

        if (typeof Office !== 'undefined' && Office.context && Office.context.document) {
            setToastMessage("Using Office.js");
            Office.context.document.setSelectedDataAsync(
                svgText,
                { coercionType: Office.CoercionType.XmlSvg },
                async (asyncResult) => {
                    if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                        console.warn("Direct vector insertion unsupported. Falling back to clipboard.");
                        await navigator.clipboard.writeText(svgText);
                        setToastMessage("✓ Copied to clipboard");
                    } else {
                        setToastMessage("✓ Icon added to slide");
                    }
                    setToastVisible(true);
                    setTimeout(() => setToastVisible(false), 2000);
                }
            );
            return;
        }
        
        await navigator.clipboard.writeText(svgText);
        setToastMessage("✓ Copied to clipboard");
        setToastVisible(true);
        setTimeout(() => setToastVisible(false), 2000);
        
    } catch (err) {
        setToastMessage("Failed to insert icon");
        setToastVisible(true);
        setTimeout(() => setToastVisible(false), 2000);
        console.error("Failed to fetch or insert", err);
    }
  };

  const handleRefreshSuggestion = (index: number) => {
      setSuggestions(prev => {
          const newSuggs = [...prev];
          const sugg = newSuggs[index];
          
          let nextPageIndex = sugg.pageIndex + 1;
          if (nextPageIndex * 10 >= sugg.allMatchedIcons.length) {
              nextPageIndex = 0; // Wrap around
          }
          
          const newTopMatches = sugg.allMatchedIcons.slice(nextPageIndex * 10, nextPageIndex * 10 + 10);
          
          newSuggs[index] = {
              ...sugg,
              pageIndex: nextPageIndex,
              topIcons: newTopMatches,
              selectedIcon: newTopMatches.length > 0 ? newTopMatches[0] : null
          };
          return newSuggs;
      });
  };

  
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [semanticIcons, setSemanticIcons] = useState<IconData[]>([]);

  // Silent background load of semantic model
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
      executeSemanticSearch(debouncedQuery, allIcons, 50)
          .then(res => {
              if (isActive) setSemanticIcons(res);
          })
          .catch(() => {
              // Ignore failure, we will just rely on keyword search
          });
          
      return () => { isActive = false; };
  }, [debouncedQuery, allIcons]);

  const filteredIcons = useMemo(() => {
    if (!allIcons.length) return [];

    let filtered = [];
    if (query.trim() === "") {
        filtered = [...allIcons];
    } else {
        // Keyword exact/prefix matches first
        const keywordResults = executeSearch(query);
        
        // Merge semantic results (deduplicating)
        const seen = new Set(keywordResults.map(i => i.id));
        const combined = [...keywordResults];
        
        for (const sIcon of semanticIcons) {
            if (!seen.has(sIcon.id)) {
                seen.add(sIcon.id);
                combined.push(sIcon);
            }
        }
        filtered = combined;
    }

    // Apply source filter
    filtered = filtered.filter(icon => {
        if (sourceFilter === 'gep') return !icon.source || icon.source !== 'external';
        if (sourceFilter === 'external') return icon.source === 'external';
        return true;
    });

    return filtered.slice(0, 300); // cap display to prevent lag
  }, [query, semanticIcons, sourceFilter, allIcons, miniSearch]);


  const gepIcons = filteredIcons.filter(i => !i.source || i.source !== 'external');
  const extIcons = filteredIcons.filter(i => i.source === 'external');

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
              <Text weight="semibold" size={400} style={{ marginBottom: "8px" }}>Couldn't load icons</Text>
              <Text style={{ marginBottom: "16px", textAlign: "center", color: "#605e5c" }}>
                  Please check your network connection and try again.
              </Text>
              <Button onClick={fetchIcons} appearance="primary">Retry</Button>
          </div>
      );
  }

  return (
    <div className={styles.root} data-version="v3.2.0-Alpha">
      <Text size={500} weight="semibold" style={{ marginBottom: "2px" }}>GEP Icon Library</Text>
      <Text size={200} style={{ color: "#a0aeb2", marginTop: "-14px", marginBottom: "8px" }}>Developed and managed by SD Design Team</Text>
      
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
          <Tooltip content="Select one or more shapes with text in PowerPoint, then click this button to get AI-powered icon suggestions." relationship="label">
              <Info16Regular style={{ color: "#605e5c", cursor: "help" }} />
          </Tooltip>
      </div>

      {noSuggestionsFound && (
          <div className={styles.suggestionStrip} style={{ textAlign: "center", padding: "20px 16px" }}>
              <Text weight="semibold" block style={{ marginBottom: "8px" }}>No suggestions found</Text>
              <Text style={{ color: "#605e5c", fontSize: "12px", marginBottom: "12px" }} block>We couldn't match any icons to your selected text.</Text>
              <Button appearance="secondary" size="small" onClick={() => setNoSuggestionsFound(false)}>Dismiss</Button>
          </div>
      )}

      {suggestions.length > 0 && (
          <div className={styles.suggestionStrip}>
              <Text weight="semibold">Suggested Icons for Selection</Text>
              
              {suggestions.map((sugg, i) => (
                  <div key={i} className={styles.suggestionRow}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                          <Tooltip content="Show different icons" relationship="label">
                              <Button 
                                  icon={<ArrowClockwise16Regular />} 
                                  appearance="transparent" 
                                  size="small" 
                                  onClick={() => handleRefreshSuggestion(i)} 
                                  style={{ minWidth: "auto", padding: "2px", color: "#0078d4" }}
                              />
                          </Tooltip>
                          <Tooltip content={sugg.text} relationship="label">
                              <Text className={styles.suggestionText} style={{ marginBottom: 0 }}>{sugg.text}</Text>
                          </Tooltip>
                      </div>
                      <div className={styles.suggestionIcons}>
                          {sugg.topIcons.length > 0 ? (
                              sugg.topIcons.map((icon) => (
                                  <div 
                                    key={icon.id} 
                                    role="button"
                                    tabIndex={0}
                                    className={`${styles.suggestionCard} ${sugg.selectedIcon?.file === icon.file ? styles.suggestionCardSelected : ""}`}
                                    onClick={() => {
                                        const newSuggs = [...suggestions];
                                        newSuggs[i] = { ...newSuggs[i], selectedIcon: icon };
                                        setSuggestions(newSuggs);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            const newSuggs = [...suggestions];
                                            newSuggs[i] = { ...newSuggs[i], selectedIcon: icon };
                                            setSuggestions(newSuggs);
                                        }
                                    }}
                                  >
                                      <Tooltip content={icon.label || (icon.tags && icon.tags[0]) || ""} relationship="label">
                                          <img loading="lazy" decoding="async" src={`assets/icons/${icon.file}`} className={styles.iconImg} style={{width: "24px", height: "24px"}} alt={icon.label} />
                                      </Tooltip>
                                  </div>
                              ))
                          ) : (
                              <Text style={{ color: "#a0aeb2", fontSize: "12px", padding: "4px 8px" }}>No icons found</Text>
                          )}
                      </div>
                  </div>
              ))}
              
              <div className={styles.confirmBar}>
                  <Button appearance="transparent" onClick={() => setSuggestions([])}>Cancel</Button>
                  <Button appearance="primary" onClick={confirmAndInsert}>Confirm & Insert</Button>
              </div>
          </div>
      )}

      <div className={styles.iconGrid}>
          {filteredIcons.length === 0 && !loading && !loadError && (
              <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "40px 16px" }}>
                  <Text weight="semibold" size={400} block style={{ marginBottom: "8px" }}>No icons found</Text>
                  <Text style={{ color: "#605e5c" }} block>We couldn't find any icons matching your criteria. Try adjusting your search or filter.</Text>
              </div>
          )}

          {sourceFilter === 'both' && filteredIcons.length > 0 ? (
              <>
                  {gepIcons.map((icon) => (
                      <Tooltip key={`gep-${icon.id}`} content={icon.label || (icon.tags && icon.tags[0]) || ""} relationship="label">
                          <Card 
                            role="button" 
                            tabIndex={0} 
                            className={styles.iconCard} 
                            onClick={() => handleInsert(icon)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleInsert(icon); } }}
                          >
                              <img loading="lazy" decoding="async" src={`assets/icons/${icon.file}`} className={styles.iconImg} alt={icon.label} />
                          </Card>
                      </Tooltip>
                  ))}
                  
                  {extIcons.length > 0 && gepIcons.length > 0 && (
                      <div className={styles.divider}>External / 3rd-Party</div>
                  )}

                  {extIcons.map((icon) => (
                      <Tooltip key={`ext-${icon.id}`} content={icon.label || (icon.tags && icon.tags[0]) || ""} relationship="label">
                          <Card 
                            role="button" 
                            tabIndex={0} 
                            className={styles.iconCard} 
                            onClick={() => handleInsert(icon)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleInsert(icon); } }}
                          >
                              <img loading="lazy" decoding="async" src={`assets/icons/${icon.file}`} className={styles.iconImg} alt={icon.label} />
                          </Card>
                      </Tooltip>
                  ))}
              </>
          ) : (
              filteredIcons.map((icon) => (
                  <Tooltip key={icon.id} content={icon.label || (icon.tags && icon.tags[0]) || ""} relationship="label">
                      <Card 
                        role="button" 
                        tabIndex={0} 
                        className={styles.iconCard} 
                        onClick={() => handleInsert(icon)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleInsert(icon); } }}
                      >
                          <img loading="lazy" decoding="async" src={`assets/icons/${icon.file}`} className={styles.iconImg} alt={icon.label} />
                      </Card>
                  </Tooltip>
              ))
          )}
      </div>

      <div className={`${styles.toast} ${toastVisible ? styles.toastVisible : ""}`}>
        {toastMessage}
      </div>
    </div>
  );
};

export default App;
