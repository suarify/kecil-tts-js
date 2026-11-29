// Server-side runtime checks for the native ONNX backend used by transformers.js in Node.
// Browsers do not need this: they use onnxruntime-web (WASM / WebGPU).

export function runtimeInfo() {
  if (typeof process === 'undefined' || !process.versions?.node) {
    return { node: false, backend: 'onnxruntime-web (WASM / WebGPU)' };
  }
  const platform = process.platform;
  const arch = process.arch;
  const supported = (
    (platform === 'win32' && (arch === 'x64' || arch === 'arm64')) ||
    (platform === 'linux' && (arch === 'x64' || arch === 'arm64')) ||
    (platform === 'darwin' && (arch === 'x64' || arch === 'arm64'))
  );
  return {
    node: true,
    version: process.versions.node,
    platform,
    arch,
    backend: 'onnxruntime-node (CPU)',
    supported,
    hint: supported
      ? 'Node 20+, onnxruntime-node native binaries and (on Windows) the Visual C++ runtime are required.'
      : 'This platform/architecture has no onnxruntime-node prebuilt binary. Use a browser or the Python package instead.',
  };
}

// Try to load onnxruntime-node. Returns { ok, error, info } instead of throwing.
export async function checkOnnxRuntime() {
  const info = runtimeInfo();
  if (!info.node) return { ok: true, info, nativeLoaded: false };
  try {
    const ort = await import('onnxruntime-node');
    return { ok: true, info, nativeLoaded: true, versions: ort.env?.versions };
  } catch (error) {
    return {
      ok: false,
      info,
      nativeLoaded: false,
      error: error?.message ?? String(error),
      suggestion: 'Use Node 20+ on a supported platform with a current Visual C++ runtime (Windows). If unavailable, run the model in a browser or use the Python package kecil_tts with onnxruntime.',
    };
  }
}
