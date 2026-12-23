import { sourceCodeUrl } from "../lib/sourceCode";

export function LicenseNotice() {
  return (
    <p>
      Coupe is free software under the{" "}
      <a href="https://www.gnu.org/licenses/agpl-3.0.html" target="_blank" rel="noreferrer">
        GNU AGPL v3
      </a>
      , with no warranty.
      {sourceCodeUrl && (
        <>
          {" "}
          <a href={sourceCodeUrl} target="_blank" rel="noreferrer">Get the source code</a>
        </>
      )}
    </p>
  );
}
