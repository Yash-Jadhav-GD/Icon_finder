import * as React from "react";
import { Card, Text, Tooltip } from "@fluentui/react-components";
import { IconData } from "./types";
import { sanitizeIconPath } from "../utils/iconFilter";

interface IconCardProps {
    icon: IconData;
    styles: Record<string, string>;
    onInsert: (icon: IconData) => void;
}

const IconCard: React.FC<IconCardProps> = React.memo(({ icon, styles, onInsert }) => {
    const safeFile = sanitizeIconPath(icon.file);
    if (!safeFile) return null;

    return (
        <Tooltip content={icon.label || (icon.tags && icon.tags[0]) || ""} relationship="label">
            <Card
                role="button"
                tabIndex={0}
                className={styles.iconCard}
                onClick={() => onInsert(icon)}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onInsert(icon);
                    }
                }}
            >
                <img loading="lazy" decoding="async" src={`assets/icons/${safeFile}`} className={styles.iconImg} alt={icon.label} />
            </Card>
        </Tooltip>
    );
});

IconCard.displayName = "IconCard";

interface IconGridProps {
    filteredIcons: IconData[];
    gepIcons: IconData[];
    extIcons: IconData[];
    sourceFilter: string;
    loading: boolean;
    loadError: boolean;
    styles: Record<string, string>;
    onInsert: (icon: IconData) => void;
}

export const IconGrid: React.FC<IconGridProps> = React.memo(
    ({ filteredIcons, gepIcons, extIcons, sourceFilter, loading, loadError, styles, onInsert }) => {
        return (
            <div className={styles.iconGrid}>
                {filteredIcons.length === 0 && !loading && !loadError && (
                    <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "40px 16px" }}>
                        <Text weight="semibold" size={400} block style={{ marginBottom: "8px" }}>
                            No icons found
                        </Text>
                        <Text style={{ color: "#605e5c" }} block>
                            We couldn't find any icons matching your criteria. Try adjusting your search or filter.
                        </Text>
                    </div>
                )}

                {sourceFilter === "both" && filteredIcons.length > 0 ? (
                    <>
                        {gepIcons.map((icon) => (
                            <IconCard key={`gep-${icon.file}`} icon={icon} styles={styles} onInsert={onInsert} />
                        ))}

                        {extIcons.length > 0 && gepIcons.length > 0 && (
                            <div className={styles.divider}>External / 3rd-Party</div>
                        )}

                        {extIcons.map((icon) => (
                            <IconCard key={`ext-${icon.file}`} icon={icon} styles={styles} onInsert={onInsert} />
                        ))}
                    </>
                ) : (
                    filteredIcons.map((icon) => <IconCard key={icon.file} icon={icon} styles={styles} onInsert={onInsert} />)
                )}
            </div>
        );
    }
);

IconGrid.displayName = "IconGrid";
