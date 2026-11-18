function download(data, filename, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function openProjectFile(input) {
  if (window.simplicial) return window.simplicial.openProject();
  return new Promise((resolve) => {
    input.value = '';
    input.onchange = async () => {
      const file = input.files?.[0];
      resolve(file ? { path: file.name, data: await file.text() } : null);
    };
    input.click();
  });
}

export async function saveFile(data, defaultPath, kind = 'sc') {
  const filters = kind === 'sc'
    ? [{ name: 'SC', extensions: ['sc'] }]
    : [{ name: 'SVG', extensions: ['svg'] }];
  if (window.simplicial) return window.simplicial.saveFile({ data, defaultPath, filters });
  download(data, defaultPath, kind === 'sc' ? 'application/json;charset=utf-8' : 'image/svg+xml;charset=utf-8');
  return { path: defaultPath };
}
