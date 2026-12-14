// Allow CSS side-effect imports (Vite handles the actual processing)
declare module '*.css' {
  const content: Record<string, string>
  export default content
}
