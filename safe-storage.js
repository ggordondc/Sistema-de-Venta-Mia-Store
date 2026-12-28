(function () {
  window.safeStorage = {
    getJSON(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        return JSON.parse(raw);
      } catch (error) {
        console.warn(`Datos inválidos en "${key}"`, error);
        window.dispatchEvent(new CustomEvent('mia-storage-warning', {
          detail: { key, message: 'Se encontraron datos inválidos y se cargó una copia segura.' }
        }));
        return fallback;
      }
    },
    setJSON(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (error) {
        console.error(`No se pudo guardar "${key}"`, error);
        window.dispatchEvent(new CustomEvent('mia-storage-warning', {
          detail: { key, message: 'No se pudieron guardar los datos. Puede que el almacenamiento esté lleno.' }
        }));
        return false;
      }
    }
  };
})();
