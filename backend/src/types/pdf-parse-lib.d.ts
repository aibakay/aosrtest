// pdf-parse's package root (index.js) has a "debug mode" that fires whenever
// module.parent is empty — which is the case under vitest — and tries to read
// a test PDF from the library's own repo, crashing the import. Importing the
// implementation file directly skips that check; this declaration gives the
// direct path the same types as the package root.
declare module "pdf-parse/lib/pdf-parse.js" {
  import pdfParse from "pdf-parse";
  export default pdfParse;
}
