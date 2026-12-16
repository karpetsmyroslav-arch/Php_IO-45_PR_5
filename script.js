'use strict';

/*
 * Практична №5, варіант 18 — каталог догляду за рослинами.
 * Уся взаємодія з сервером — через fetch() і JSON, без перезавантаження сторінки.
 *
 *   GET  api_list.php[?q=...]        список рослин (живий пошук за назвою)
 *   GET  api_list.php?needs_water=1  рослини, що потребують поливу
 *   POST api_add.php                 додати рослину (201 + доданий запис)
 *   POST api_water.php               відмітити полив (запис оновлюється)
 *
 * DOM будується через createElement + textContent, а не innerHTML,
 * тому введені користувачем назви не можуть вставити HTML/скрипт (XSS).
 */

const tableBody = document.querySelector('#results tbody');
const resultsCount = document.getElementById('results-count');
const needsList = document.getElementById('needs-water');
const needsCount = document.getElementById('needs-count');
const searchInput = document.getElementById('search');
const addForm = document.getElementById('add-form');
const formStatus = document.getElementById('form-status');

const COLUMNS = 6;
let listController = null; // AbortController останнього запиту пошуку
let searchTimer = null;

/* ================= HTTP ================= */

/** Помилка відповіді API з HTTP-статусом і деталями валідації. */
class ApiError extends Error {
    constructor(message, status, details = {}) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

/**
 * fetch + перевірка response.ok + розбір JSON.
 * Мережеві збої (сервер вимкнено, немає зв'язку) ловимо через .catch().
 */
async function apiRequest(url, options = {}) {
    const response = await fetch(url, options).catch((err) => {
        if (err.name === 'AbortError') throw err; // запит скасовано новішим — не помилка
        throw new ApiError('Немає зв’язку з сервером. Перевірте, чи запущено вебсервер.', 0);
    });

    let data = null;
    try {
        data = await response.json();
    } catch {
        // Сервер повернув не JSON (напр. HTML-сторінку з PHP-помилкою)
        throw new ApiError(`Сервер повернув некоректну відповідь (HTTP ${response.status})`, response.status);
    }

    if (!response.ok) {
        throw new ApiError(data?.error || `Помилка сервера (HTTP ${response.status})`, response.status, data?.details);
    }
    return data;
}

function postJson(url, body) {
    return apiRequest(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(body),
    });
}

/* ================= Допоміжні ================= */

/** 'YYYY-MM-DD' → 'DD.MM.YYYY' */
function formatDate(iso) {
    const [y, m, d] = String(iso).split('-');
    return d && m && y ? `${d}.${m}.${y}` : iso;
}

function todayIso() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    for (const child of [].concat(children)) {
        node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
}

function waterButton(plant) {
    const btn = el('button', { type: 'button', className: 'btn btn-water', textContent: 'Полито сьогодні' });
    btn.dataset.action = 'water';
    btn.dataset.id = plant.id;
    return btn;
}

/** Чи підходить рослина під поточний текст пошуку (як LIKE на сервері). */
function matchesSearch(plant) {
    const q = searchInput.value.trim().toLocaleLowerCase('uk');
    return q === '' || plant.name.toLocaleLowerCase('uk').includes(q);
}

/* ================= Таблиця ================= */

function createRow(plant) {
    const status = plant.needs_water
        ? el('span', { className: 'badge badge-due', textContent: 'Потребує поливу' })
        : el('span', { className: 'badge badge-ok', textContent: `Наступний: ${formatDate(plant.next_watering_at)}` });

    const tr = el('tr', {}, [
        el('td', { className: 'num', textContent: plant.id }),
        el('td', { textContent: plant.name }),
        el('td', { className: 'num', textContent: plant.watering_interval_days }),
        el('td', { textContent: formatDate(plant.last_watered_at) }),
        el('td', {}, status),
        el('td', {}, waterButton(plant)),
    ]);
    tr.dataset.id = plant.id;
    return tr;
}

/** Повідомлення (завантаження / порожньо / помилка) у тому ж контейнері. */
function showTableMessage(text, type) {
    tableBody.replaceChildren(el('tr', { className: type }, el('td', { colSpan: COLUMNS, textContent: text })));
    updateResultsCount();
}

function renderTable(plants) {
    if (plants.length === 0) {
        const q = searchInput.value.trim();
        showTableMessage(q ? `Нічого не знайдено за запитом «${q}».` : 'У каталозі ще немає рослин.', 'empty');
        return;
    }
    tableBody.replaceChildren(...plants.map(createRow));
    updateResultsCount();
}

function updateResultsCount() {
    resultsCount.textContent = tableBody.querySelectorAll('tr[data-id]').length;
}

/** Крок 3–4: завантаження списку (усього або з фільтром q). */
async function loadPlants() {
    const q = searchInput.value.trim();
    const url = q ? 'api_list.php?q=' + encodeURIComponent(q) : 'api_list.php';

    // Скасовуємо попередній запит, щоб повільна стара відповідь не перезаписала нову
    listController?.abort();
    listController = new AbortController();

    try {
        const plants = await apiRequest(url, { signal: listController.signal });
        renderTable(plants);
    } catch (err) {
        if (err.name === 'AbortError') return;
        showTableMessage(`Не вдалося завантажити список: ${err.message}`, 'error');
    }
}

/* ================= «Потребують поливу» ================= */

function createNeedsItem(plant) {
    const info = el('div', {}, [
        el('strong', { textContent: plant.name }),
        el('div', {
            className: 'needs-meta',
            textContent: `останній полив ${formatDate(plant.last_watered_at)} · кожні ${plant.watering_interval_days} дн.`,
        }),
    ]);
    const li = el('li', {}, [info, waterButton(plant)]);
    li.dataset.id = plant.id;
    return li;
}

function updateNeedsCount() {
    const items = needsList.querySelectorAll('li[data-id]:not(.leaving)');
    needsCount.textContent = items.length;
    if (needsList.querySelectorAll('li[data-id]').length === 0) {
        needsList.replaceChildren(el('li', { className: 'empty', textContent: 'Усі рослини политі вчасно 🌿' }));
    }
}

function renderNeeds(plants) {
    needsList.replaceChildren(...plants.map(createNeedsItem));
    updateNeedsCount();
}

async function loadNeedsWater() {
    try {
        renderNeeds(await apiRequest('api_list.php?needs_water=1'));
    } catch (err) {
        needsCount.textContent = '!';
        needsList.replaceChildren(el('li', { className: 'empty status error', textContent: `Не вдалося завантажити: ${err.message}` }));
    }
}

function addToNeeds(plant) {
    needsList.querySelector('li.empty, li.placeholder')?.remove();
    needsList.append(createNeedsItem(plant));
    updateNeedsCount();
}

/** Рослина зникає зі списку «потребують поливу» з короткою анімацією. */
function removeFromNeeds(id) {
    const li = needsList.querySelector(`li[data-id="${id}"]`);
    if (!li) return;
    li.classList.add('leaving');
    updateNeedsCount();
    li.addEventListener('transitionend', () => { li.remove(); updateNeedsCount(); }, { once: true });
    setTimeout(() => { if (li.isConnected) { li.remove(); updateNeedsCount(); } }, 500); // запасний варіант
}

/* ================= Полив ================= */

async function waterPlant(id) {
    const buttons = document.querySelectorAll(`button[data-action="water"][data-id="${id}"]`);
    buttons.forEach((b) => { b.disabled = true; });

    try {
        const plant = await postJson('api_water.php', { id });

        // Оновлюємо рядок у таблиці (дата, стан) без перезавантаження
        const row = tableBody.querySelector(`tr[data-id="${plant.id}"]`);
        if (row) {
            const fresh = createRow(plant);
            fresh.classList.add('flash');
            row.replaceWith(fresh);
        }
        if (!plant.needs_water) removeFromNeeds(plant.id);
        setStatus(`«${plant.name}» полито ${formatDate(plant.last_watered_at)}.`, 'ok');
    } catch (err) {
        buttons.forEach((b) => { b.disabled = false; });
        setStatus(`Не вдалося відмітити полив: ${err.message}`, 'error');
        if (err.status === 404) { loadPlants(); loadNeedsWater(); } // запис видалили в іншій вкладці
    }
}

// Делегування: одна підписка обслуговує кнопки і в таблиці, і в списку поливу
document.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-action="water"]');
    if (btn && !btn.disabled) waterPlant(Number(btn.dataset.id));
});

/* ================= Додавання ================= */

function setStatus(text, type = '') {
    formStatus.textContent = text;
    formStatus.className = 'status' + (type ? ' ' + type : '');
}

function clearFieldErrors() {
    addForm.querySelectorAll('[data-error-for]').forEach((s) => { s.textContent = ''; });
    addForm.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
}

function showFieldErrors(details = {}) {
    for (const [field, message] of Object.entries(details)) {
        const slot = addForm.querySelector(`[data-error-for="${field}"]`);
        if (slot) slot.textContent = message;
        addForm.elements[field]?.setAttribute('aria-invalid', 'true');
    }
}

addForm.addEventListener('submit', async (event) => {
    event.preventDefault(); // замість класичного «форма → перезавантаження сторінки»

    clearFieldErrors();
    const payload = Object.fromEntries(new FormData(addForm));
    payload.name = payload.name.trim();

    const submitBtn = addForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    setStatus('Збереження…');

    try {
        const plant = await postJson('api_add.php', payload); // 201 Created

        // Новий рядок додається в кінець таблиці, якщо відповідає поточному пошуку
        if (matchesSearch(plant)) {
            tableBody.querySelector('tr.empty, tr.placeholder')?.remove();
            const row = createRow(plant);
            row.classList.add('flash');
            tableBody.append(row);
            updateResultsCount();
            setStatus(`Додано «${plant.name}» (id ${plant.id}).`, 'ok');
        } else {
            setStatus(`Додано «${plant.name}» (id ${plant.id}) — не показано, бо не відповідає пошуку.`, 'ok');
        }
        if (plant.needs_water) addToNeeds(plant);

        addForm.reset();
        addForm.elements.name.focus();
    } catch (err) {
        showFieldErrors(err.details);
        setStatus(err.message, 'error');
    } finally {
        submitBtn.disabled = false;
    }
});

/* ================= Пошук ================= */

// Подія input спрацьовує на кожен символ; невелика затримка зменшує кількість запитів
searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadPlants, 250);
});

/* ================= Старт ================= */

addForm.elements.last_watered_at.max = todayIso();
loadPlants();
loadNeedsWater();
