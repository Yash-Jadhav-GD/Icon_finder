export interface IconData {
    id: string;
    file: string;
    label: string;
    tags: string[];
    aliases?: string[];
    category?: string;
    subCategory?: string;
    businessProcesses?: string[];
    source?: string;
    svgBase64?: string;
}

export interface ShapeData {
    shapeId: number;
    text: string;
    left: number;
    top: number;
    width: number;
    height: number;
}

export interface SuggestionState {
    shapeId: number;
    text: string;
    topIcons: IconData[];
    selectedIcon: IconData | null;
    allMatchedIcons: IconData[];
    pageIndex: number;
}

export interface AppProps {
  title?: string;
}