/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AGENT_CORE_URL?: string;
  readonly VITE_DEFAULT_CLIENT?: string;
  readonly VITE_PORTAL_WEB_URL?: string;
  /** 쉼표로 구분한 추가 부모 origin (에이전트 웹을 iframe으로 띄우는 곳) */
  readonly VITE_TRUSTED_PARENT_ORIGINS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
