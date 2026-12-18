interface ImportMetaEnv {
  /** Base URL of a real backend. Empty or unset means same origin. */
  readonly VITE_API_URL?: string;
  /** Set to "off" to skip the mock server and talk to VITE_API_URL directly. */
  readonly VITE_API_MOCKS?: 'on' | 'off';
}
