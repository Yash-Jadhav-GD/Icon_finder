import * as React from "react";
import { createRoot } from "react-dom/client";
import App from "./components/App";
import { FluentProvider, webLightTheme, Theme } from "@fluentui/react-components";

/* global document, Office, module, require, HTMLElement */

const title = "Contoso Task Pane Add-in";

const customTheme: Theme = {
  ...webLightTheme,
  fontFamilyBase: "'Aptos', 'Segoe UI', sans-serif",
};

const rootElement: HTMLElement | null = document.getElementById("container");
const root = rootElement ? createRoot(rootElement) : undefined;

/* Render application after Office initializes */
const renderApp = (Component: React.ComponentType<{ title?: string }>) => {
  root?.render(
    <FluentProvider theme={customTheme}>
      <Component title={title} />
    </FluentProvider>
  );
};

Office.onReady(() => {
  renderApp(App);
});

if ((module as any).hot) {
  (module as any).hot.accept("./components/App", () => {
    const NextApp = require("./components/App").default;
    renderApp(NextApp);
  });
}
