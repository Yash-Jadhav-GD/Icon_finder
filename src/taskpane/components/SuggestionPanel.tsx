import * as React from "react";
import { Text, Tooltip, Button } from "@fluentui/react-components";
import { ArrowClockwise16Regular } from "@fluentui/react-icons";
import { IconData, SuggestionState } from "./types";
import { sanitizeIconPath } from "../utils/iconFilter";

interface SuggestionPanelProps {
    suggestions: SuggestionState[];
    styles: Record<string, string>;
    onRefresh: (index: number) => void;
    onSelectIcon: (index: number, icon: IconData) => void;
    onCancel: () => void;
    onConfirm: () => void;
}

export const SuggestionPanel: React.FC<SuggestionPanelProps> = React.memo(
    ({ suggestions, styles, onRefresh, onSelectIcon, onCancel, onConfirm }) => {
        if (suggestions.length === 0) return null;

        return (
            <div className={styles.suggestionStrip}>
                <Text weight="semibold">Suggested Icons for Selection</Text>

                {suggestions.map((sugg, i) => (
                    <div key={`${sugg.shapeId}-${i}`} className={styles.suggestionRow}>
                        <div style={{ display: "flex", alignItems: "center", gap: "4px", marginBottom: "4px" }}>
                            <Tooltip content="Show different icons" relationship="label">
                                <Button
                                    icon={<ArrowClockwise16Regular />}
                                    appearance="transparent"
                                    size="small"
                                    onClick={() => onRefresh(i)}
                                    style={{ minWidth: "auto", padding: "2px", color: "#0078d4" }}
                                />
                            </Tooltip>
                            <Tooltip content={sugg.text} relationship="label">
                                <Text className={styles.suggestionText} style={{ marginBottom: 0 }}>
                                    {sugg.text}
                                </Text>
                            </Tooltip>
                        </div>
                        <div className={styles.suggestionIcons}>
                            {sugg.topIcons.length > 0 ? (
                                sugg.topIcons.map((icon) => {
                                    const safeFile = sanitizeIconPath(icon.file);
                                    if (!safeFile) return null;
                                    return (
                                        <div
                                            key={icon.file}
                                            role="button"
                                            tabIndex={0}
                                            className={`${styles.suggestionCard} ${
                                                sugg.selectedIcon?.file === icon.file ? styles.suggestionCardSelected : ""
                                            }`}
                                            onClick={() => onSelectIcon(i, icon)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" || e.key === " ") {
                                                    e.preventDefault();
                                                    onSelectIcon(i, icon);
                                                }
                                            }}
                                        >
                                            <Tooltip content={icon.label || (icon.tags && icon.tags[0]) || ""} relationship="label">
                                                <img
                                                    loading="lazy"
                                                    decoding="async"
                                                    src={`assets/icons/${safeFile}`}
                                                    className={styles.iconImg}
                                                    style={{ width: "24px", height: "24px" }}
                                                    alt={icon.label}
                                                />
                                            </Tooltip>
                                        </div>
                                    );
                                })
                            ) : (
                                <Text style={{ color: "#a0aeb2", fontSize: "12px", padding: "4px 8px" }}>No icons found</Text>
                            )}
                        </div>
                    </div>
                ))}

                <div className={styles.confirmBar}>
                    <Button appearance="transparent" onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button appearance="primary" onClick={onConfirm}>
                        Confirm & Insert
                    </Button>
                </div>
            </div>
        );
    }
);

SuggestionPanel.displayName = "SuggestionPanel";
