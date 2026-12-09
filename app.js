(() => {
  'use strict';

  const products = Array.isArray(window.AC_PRODUCTS) ? window.AC_PRODUCTS : [];
  const $ = id => document.getElementById(id);
  const selectedBrands = new Set();

  const el = {
    search: $('search'), capacity: $('tonnage-range'), stars: $('stars'),
    price: $('price'), priceValue: $('price-value'),
    iseer: $('iseer'), iseerValue: $('iseer-value'),
    noise: $('noise'), noiseValue: $('noise-value'),
    brands: $('brand-options'), brandHint: $('brand-hint'),
    brandToggle: $('brand-toggle'), sort: $('sort'),
    grid: $('product-grid'), count: $('results-count'),
    empty: $('empty-state'), reset: $('reset-filters'),
    emptyReset: $('empty-reset')
  };

  if (!products.length) {
    el.grid.textContent = 'Product data could not be loaded. Check data.js.';
    console.error('AC Finder: no products loaded.');
    return;
  }

  const number = value => value === '' || value == null || !Number.isFinite(Number(value))
    ? null : Number(value);

  const money = value => new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0
  }).format(value);

  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);

  const nameOf = product => product.name || product.model || product.amazon_title || 'Air Conditioner';
  const listingOf = product => product.listing || product.amazon_url || '';
  const specsOf = product => product.specSource || product.spec_source || '';
  const brandKey = brand => String(brand || '').trim().toLocaleLowerCase();

  function noiseMaximum(product) {
    // null case for noise
    if (Object.prototype.hasOwnProperty.call(product, 'noiseMax')) {
      return number(product.noiseMax);
    }
    const values = String(product.noise || '').match(/\d+(?:\.\d+)?/g);
    return values ? Math.max(...values.map(Number)) : null;
  }

  const numbers = field => products.map(product => number(product[field])).filter(value => value !== null);
  const prices = numbers('price');
  const efficiencies = numbers('iseer');
  const noiseFigures = products.map(noiseMaximum).filter(value => value !== null);
  const minPrice = prices.length ? Math.min(...prices) : 0;
  const maxPrice = prices.length ? Math.max(...prices) : 100000;
  const maxIseer = efficiencies.length ? Math.ceil(Math.max(...efficiencies) * 10) / 10 : 6;
  const minNoise = noiseFigures.length ? Math.floor(Math.min(...noiseFigures)) : 20;
  const maxNoise = noiseFigures.length ? Math.ceil(Math.max(...noiseFigures)) : 60;

  // normalize brand-name variants
  const brandVariants = new Map();
  products.forEach(product => {
    if (!product.brand) return;
    const key = brandKey(product.brand);
    if (!brandVariants.has(key)) brandVariants.set(key, new Set());
    brandVariants.get(key).add(String(product.brand).trim());
  });

  const brands = [...brandVariants].map(([key, variants]) => {
    const names = [...variants];
    const display = names.find(name => name !== name.toUpperCase()) || names[0];
    return { key, display };
  }).sort((a, b) => a.display.localeCompare(b.display));

  const capacityBands = {
    all: null,
    '0.5-1': { min: 0.5, max: 1, includeMin: true },
    '1-1.5': { min: 1, max: 1.5, includeMin: false },
    '1.5-2': { min: 1.5, max: 2, includeMin: false },
    '2-2.5': { min: 2, max: 2.5, includeMin: false },
    '2.5+': { min: 2.5, max: Infinity, includeMin: false }
  };

  function matchesCapacity(value) {
    const band = capacityBands[el.capacity.value];
    if (!band) return true;
    if (value === null) return false;
    return (band.includeMin ? value >= band.min : value > band.min) && value <= band.max;
  }

  function renderBrands() {
    el.brands.innerHTML = brands.map(({ key, display }) => `
      <label class="brand-chip">
        <input type="checkbox" value="${escapeHTML(key)}">
        <span>${escapeHTML(display)}</span>
      </label>
    `).join('');
  }

  function setBrandsExpanded(expanded) {
    el.brands.classList.toggle('is-expanded', expanded);
    el.brandToggle.setAttribute('aria-expanded', String(expanded));
    el.brandToggle.setAttribute('aria-label', expanded ? 'Show brands in one row' : 'Show all brands');
    el.brandToggle.title = expanded ? 'Show brands in one row' : 'Show all brands';
  }

  function updateBrandCount() {
    el.brandHint.textContent = selectedBrands.size ? `${selectedBrands.size} selected` : 'All';
  }

  function setupSliders() {
    el.price.min = minPrice;
    el.price.max = maxPrice;
    el.price.value = maxPrice;
    el.iseer.min = 0;
    el.iseer.max = maxIseer;
    el.iseer.value = 0;
    el.noise.min = minNoise;
    el.noise.max = maxNoise;
    el.noise.value = maxNoise;
    updateSliderLabels();
  }

  function updateSliderLabels() {
    const iseer = Number(el.iseer.value);
    el.iseerValue.textContent = iseer === 0 ? 'Any' : iseer.toFixed(1);
    const price = Number(el.price.value);
    el.priceValue.textContent = price >= maxPrice ? 'No limit' : money(price);
    const noise = Number(el.noise.value);
    el.noiseValue.textContent = noise >= maxNoise ? 'No limit' : `${noise} dB`;
  }

  function filterProducts() {
    const query = el.search.value.trim().toLocaleLowerCase();
    const stars = el.stars.value;
    const minIseer = Number(el.iseer.value);
    const maxPriceAllowed = Number(el.price.value);
    const maxNoiseAllowed = Number(el.noise.value);
    const noiseFilterActive = maxNoiseAllowed < maxNoise;

    return products.filter(product => {
      const price = number(product.price);
      const iseer = number(product.iseer);
      const noise = noiseMaximum(product);
      const searchable = [
        nameOf(product), product.brand, product.notes, product.productType,
        product.product_type, product.tonnes, product.stars,
        product.iseer, product.noise, product.price
      ].join(' ').toLocaleLowerCase();

      return (!query || searchable.includes(query))
        && (!selectedBrands.size || selectedBrands.has(brandKey(product.brand)))
        && matchesCapacity(number(product.tonnes))
        && (stars === 'all' || Number(product.stars) === Number(stars))
        && (minIseer === 0 || (iseer !== null && iseer >= minIseer))
        && (price === null || price <= maxPriceAllowed)
        && (!noiseFilterActive || noise === null || noise <= maxNoiseAllowed);
    });
  }

  function sortProducts(list) {
    const compare = (field, direction = 1) => (a, b) => {
      const x = number(a[field]);
      const y = number(b[field]);
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return (x - y) * direction;
    };

    switch (el.sort.value) {
      case 'price-asc': list.sort(compare('price')); break;
      case 'price-desc': list.sort(compare('price', -1)); break;
      case 'iseer-desc': list.sort(compare('iseer', -1)); break;
      case 'capacity-asc': list.sort(compare('tonnes')); break;
      case 'noise-asc':
        list.sort((a, b) => (noiseMaximum(a) ?? Infinity) - (noiseMaximum(b) ?? Infinity));
        break;
      case 'name-asc': list.sort((a, b) => nameOf(a).localeCompare(nameOf(b))); break;
    }
    return list;
  }

  function productCard(product) {
    const price = number(product.price);
    const tonnes = number(product.tonnes);
    const stars = number(product.stars);
    const iseer = number(product.iseer);
    const name = nameOf(product);
    const listing = listingOf(product);
    const specs = specsOf(product);
    const image = product.image ? `
      <img class="product-image" src="${escapeHTML(product.image)}"
        alt="${escapeHTML(name)}" loading="lazy" referrerpolicy="no-referrer"
        onerror="this.hidden=true;this.nextElementSibling.hidden=false">
      <span class="image-fallback" hidden>Image unavailable</span>
    ` : '<span class="image-fallback">Image unavailable</span>';

    return `
      <article class="product-card">
        <div class="product-image-wrap">${image}</div>
        <div class="card-content">
          <div class="card-brand">${escapeHTML(product.brand || '')}</div>
          <div class="product-title-row">
            <h3 class="product-name">${escapeHTML(name)}</h3>
            ${specs ? `<a class="spec-link" href="${escapeHTML(specs)}" target="_blank" rel="noopener noreferrer">Specifications ↗</a>` : ''}
          </div>
          <div class="price-row">
            <div class="price-block">
              <span class="price">${price === null ? 'Price unavailable' : money(price)}</span>
              <span class="price-caption">${product.priceChecked ? `Price checked: ${escapeHTML(product.priceChecked)}` : 'Catalogue price'}</span>
            </div>
            ${listing ? `<a class="amazon-button" href="${escapeHTML(listing)}" target="_blank" rel="noopener noreferrer">Buy on Amazon ↗</a>` : ''}
          </div>
          <div class="spec-grid">
            <div class="spec"><span class="spec-label">Capacity</span><span class="spec-value">${tonnes === null ? 'Not reported' : `${tonnes} T`}</span></div>
            <div class="spec"><span class="spec-label">Energy rating</span><span class="spec-value">${stars === null ? 'Not reported' : `${stars} star`}</span></div>
            <div class="spec"><span class="spec-label">ISEER</span><span class="spec-value">${iseer === null ? 'Not reported' : iseer.toFixed(2)}</span></div>
            <div class="spec"><span class="spec-label">Indoor noise</span><span class="spec-value">${escapeHTML(product.noise || 'Not reported')}</span></div>
          </div>
          ${product.notes ? `<details class="note-details"><summary>Data note</summary><p>${escapeHTML(product.notes)}</p></details>` : ''}
        </div>
      </article>
    `;
  }

  function render() {
    const list = sortProducts(filterProducts());
    el.count.textContent = `Showing ${list.length} of ${products.length} models`;
    el.grid.innerHTML = list.map(productCard).join('');
    el.grid.hidden = list.length === 0;
    el.empty.hidden = list.length !== 0;
  }

  function reset() {
    el.search.value = '';
    el.capacity.value = 'all';
    el.stars.value = 'all';
    el.price.value = maxPrice;
    el.iseer.value = 0;
    el.noise.value = maxNoise;
    el.sort.value = 'default';
    selectedBrands.clear();
    el.brands.querySelectorAll('input').forEach(input => { input.checked = false; });
    setBrandsExpanded(false);
    updateBrandCount();
    updateSliderLabels();
    render();
  }

  renderBrands();
  setupSliders();

  el.brandToggle.addEventListener('click', () => {
    setBrandsExpanded(!el.brands.classList.contains('is-expanded'));
  });

  el.brands.addEventListener('change', event => {
    const input = event.target;
    if (input.type !== 'checkbox') return;
    if (input.checked) selectedBrands.add(input.value);
    else selectedBrands.delete(input.value);
    updateBrandCount();
    render();
  });

  el.search.addEventListener('input', render);
  el.capacity.addEventListener('change', render);
  el.stars.addEventListener('change', render);
  el.sort.addEventListener('change', render);
  [el.price, el.iseer, el.noise].forEach(input => input.addEventListener('input', () => {
    updateSliderLabels();
    render();
  }));

  el.reset.addEventListener('click', reset);
  el.emptyReset.addEventListener('click', reset);
  updateBrandCount();
  setBrandsExpanded(false);
  render();
  console.log(`AC Finder loaded: ${products.length} products.`);
})();
