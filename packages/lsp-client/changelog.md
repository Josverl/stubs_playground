# Changelog

## Unreleased

### Fixed

- Normalized markup diagnostic messages to text for compatibility with the LSP
  libraries used by Pyright 1.1.414, preserving string diagnostic APIs.

## 0.3.7 - 2026-09-22

### Fixed

- Concurrent equivalent `installStubPackage()` calls now share one worker
  request, preventing duplicate downloads before an integration restarts
  Pyright for the newly cached package.

### Changed

- `StubPackageRelease.filename`, `.size`, and `.uploadTime` are optional. The
  worker now derives most releases from its catalog, where no wheel metadata
  exists, and `version` may be a `1.29.0.*` specifier.

## 0.3.5 - 2026-09-02

### Changed

- Moved the npm package to the `@mp-typing/lsp-client` name.

## 0.3.4 - 2026-09-01

### Added

- Added verified remote worker runtime selection with immutable manifests,
  same-origin caching, and last-known-good fallback behavior.
- Added worker control protocol and capability negotiation before initialization.
- Added verified external stub catalogs, board archives, and type-only overlays.

### Fixed

- Graceful disconnect now follows the LSP `shutdown` and `exit` sequence with a
  bounded shutdown timeout.
- Browser package harnesses no longer depend on the repository's `node_modules`
  tree and now exercise explicit board selection consistently.

## 0.3.2 - 2026-08-23

### Added

- TypeScript declarations generated from the JSDoc are now published in `types/`
  and exposed through the package `types` export condition. JavaScript
  consumption is unchanged.
- Public types (`LSPClientConfig`, `LSPClientResult`, `LSPPluginOptions`,
  `WorkspaceDiagnostic`, `WorkerTransportOptions`, `StubPackageCatalogEntry`,
  `StubPackageRelease`, `InstalledStubPackage`, `WorkerFsEntry`, `LSPTransport`,
  `LSPCompletionItem`, `CodeMirrorCompletionOption`) are re-exported from the
  package entry point.

### Fixed

- `createLSPClient` no longer forwards `diagnosticMode` to the worker transport,
  which never accepted it. Pyright still receives the setting through the client
  configuration, so behavior is unchanged.

### Changed

- Default `typeshedPath` resolution now uses `/typeshed-micropython`.
- `WorkerTransport.listStubPackages(filters)` now accepts family, firmware version, port, and board filters.
- `WorkerTransport.getStubPackageCatalog(filters)` exposes available firmware versions and the detected default firmware version.
- Stub discovery without family or version filters now defaults to MicroPython's highest stable available firmware release.
- Stub package catalog entries now expose firmware family, compatible firmware versions, port, and board metadata.