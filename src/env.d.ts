/// <reference types="vite/client" />
interface Window { selah?: import('./lib/bridge').NativeBridge; claude?: any; queryLocalFonts?: () => Promise<{ family: string }[]> }
