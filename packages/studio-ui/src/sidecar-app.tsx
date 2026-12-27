import { OasisEmbeddedApp, type OasisAppProps } from './App.js';
import { getStudioTransport } from './api-client.js';
import { useSidecarHostSync } from './useSidecarHostSync.js';

export function OasisApp(props: OasisAppProps = {}) {
  return (
    <OasisEmbeddedApp
      {...props}
      transport={props.transport ?? getStudioTransport()}
      useHostSync={props.useHostSync ?? useSidecarHostSync}
    />
  );
}

export const OasisStudioApp = OasisApp;
