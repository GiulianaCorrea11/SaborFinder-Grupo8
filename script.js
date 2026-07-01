import { recetas } from './data.js';

/* ==========================================================================
   ESTADO GLOBAL & DATOS INICIALES (SEMILLA)
   ========================================================================== */
let appState = {
    users: [
        { username: 'admin', password: 'admin123', email: 'admin@saborfinder.com' }
    ],
    activeUser: null,
    favoritos: [],
    notas: [],
    historialBusquedas: []
};

// Cargar estado inicial o generar semillas
function initStorage() {
    const savedState = localStorage.getItem('saborfinder_app_state');
    if (savedState) {
        try {
            appState = JSON.parse(savedState);
            // Asegurar que hay al menos un usuario
            if (!appState.users || appState.users.length === 0) {
                appState.users = [{ username: 'admin', password: 'admin123', email: 'admin@saborfinder.com' }];
            }
        } catch (e) {
            console.error("Error al cargar localStorage, usando semillas por defecto", e);
            seedData();
        }
    } else {
        seedData();
        saveToStorage();
    }
}

function saveToStorage() {
    localStorage.setItem('saborfinder_app_state', JSON.stringify(appState));
}
const savedUser = localStorage.getItem('saborfinder_user') || null;
const state = {
    usuarioLogueado: savedUser,
    // Estructura de favoritos: [{ id, nombre }]
    favoritos: savedUser ? (JSON.parse(localStorage.getItem(`saborfinder_favs_${savedUser.toLowerCase()}`)) || []) : [],
    // Estructura de notas: { recetaId: "texto de nota" }
    notas: savedUser ? (JSON.parse(localStorage.getItem(`saborfinder_notes_${savedUser.toLowerCase()}`)) || {}) : {},
    // Historial de búsquedas únicas (máximo 10)
    historialBusquedas: JSON.parse(localStorage.getItem('saborfinder_history')) || [],

    // Filtros activos
    filtros: {
        texto: '',
        categoria: 'Todos',
        etiquetas: new Set(),
        fechaInicio: '',
        fechaFin: ''
    },

    // Configuración de vista
    orden: 'relevance',
    paginaActual: 1,
    recetasPorPagina: 8,
    resultadosFiltrados: [], // Array con las recetas que pasaron los filtros
    recetaSeleccionada: null  // Para el modal de detalles
};

// Instancias de Modales Bootstrap
let loginModalInstance = null;
let detailModalInstance = null;
let forgotPasswordModalInstance = null;
let registerModalInstance = null;

// Gestión de usuarios simulados
function obtenerUsuarios() {
    const usersStr = localStorage.getItem('saborfinder_users');
    if (usersStr) {
        try {
            return JSON.parse(usersStr);
        } catch (e) {
            console.error("Error al parsear usuarios registrados, usando por defecto.", e);
        }
    }
    const defaultUsers = [{ username: 'admin', password: 'admin123', email: 'admin@saborfinder.com' }];
    localStorage.setItem('saborfinder_users', JSON.stringify(defaultUsers));
    return defaultUsers;
}

function guardarUsuario(nuevoUsuario) {
    const users = obtenerUsuarios();
    users.push(nuevoUsuario);
    localStorage.setItem('saborfinder_users', JSON.stringify(users));
}

// ==========================================================================
// SELECTORES DOM
// ==========================================================================
const btnLoginTrigger = document.getElementById('btn-login-trigger');
const btnLogout = document.getElementById('btn-logout');
const userLoggedTop = document.getElementById('user-logged-top');
const usernameTop = document.getElementById('username-top');

const navBtnHome = document.getElementById('nav-btn-home');
const navBtnFavs = document.getElementById('nav-btn-favs');
const badgeFavsSidebar = document.getElementById('badge-favs-sidebar');
const searchHistoryList = document.getElementById('search-history-list');
const searchHistoryEmpty = document.getElementById('search-history-empty');

const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const headerSearchInput = document.getElementById('header-search-input');
const categoriesContainer = document.getElementById('categories-container');
const tagChipsContainer = document.getElementById('tag-chips-container');

const filterDateStart = document.getElementById('filter-date-start');
const filterDateEnd = document.getElementById('filter-date-end');
const sortSelect = document.getElementById('sort-select');
const btnClearFilters = document.getElementById('btn-clear-filters');
const btnEmptyClear = document.getElementById('btn-empty-clear');

const contenedorRecetas = document.getElementById('contenedor-recetas');
const recetasSkeleton = document.getElementById('recetas-skeleton');
const recetasEmpty = document.getElementById('recetas-empty');
const contadorRecetasTotal = document.getElementById('contador-recetas-total');
const resultadosTitulo = document.getElementById('resultados-titulo');
const paginacionContainer = document.getElementById('paginacion-container');

const sidePanelLoggedOut = document.getElementById('side-panel-logged-out');
const sidePanelLoggedIn = document.getElementById('side-panel-logged-in');
const btnLoginSidebar = document.getElementById('btn-login-sidebar');
const profileName = document.getElementById('profile-name');
const statFavsCount = document.getElementById('stat-favs-count');
const statNotesCount = document.getElementById('stat-notes-count');
const listaFavoritosLateral = document.getElementById('lista-favoritos-lateral');

const loginForm = document.getElementById('loginForm');
const loginUsername = document.getElementById('loginUsername');
const loginPassword = document.getElementById('loginPassword');

// Elementos de Modales de Autenticación
const forgotPasswordForm = document.getElementById('forgotPasswordForm');
const forgotPasswordEmail = document.getElementById('forgotPasswordEmail');
const mensajeForgot = document.getElementById('mensaje-forgot');

const registerForm = document.getElementById('registerForm');
const registerUsername = document.getElementById('registerUsername');
const registerEmail = document.getElementById('registerEmail');
const registerPassword = document.getElementById('registerPassword');
const registerConfirmPassword = document.getElementById('registerConfirmPassword');
const mensajeRegister = document.getElementById('mensaje-register');

// Elementos de detalle de receta
const detailImage = document.getElementById('detail-image');
const recipeDetailLabel = document.getElementById('recipeDetailLabel');
const detailBadges = document.getElementById('detail-badges');
const detailDescription = document.getElementById('detail-description');
const detailIngredients = document.getElementById('detail-ingredients');
const detailInstructions = document.getElementById('detail-instructions');
const detailShareLink = document.getElementById('detail-share-link');

const noteLoginAlert = document.getElementById('note-login-alert');
const noteEditorContainer = document.getElementById('note-editor-container');
const recipeNoteInput = document.getElementById('recipe-note-input');
const btnSaveNote = document.getElementById('btn-save-note');
const noteSaveSuccess = document.getElementById('note-save-success');

// ==========================================================================
// LÓGICA DE FILTRADO, BÚSQUEDA Y ORDENAMIENTO
// ==========================================================================

// Calcula la relevancia de una receta en base a la coincidencia con un texto
function calcularRelevancia(receta, consulta) {
    if (!consulta) return 0;
    const q = consulta.toLowerCase().trim();
    let score = 0;
    const titulo = receta.titulo.toLowerCase();

    // Coincidencia exacta en el título
    if (titulo === q) score += 20;
    // El título comienza con el texto
    else if (titulo.startsWith(q)) score += 12;
    // El título contiene el texto
    else if (titulo.includes(q)) score += 6;

    // Buscar coincidencias individuales por palabra
    const palabras = q.split(/\s+/).filter(w => w.length > 1);
    palabras.forEach(palabra => {
        if (titulo.includes(palabra)) score += 3;
        if (receta.categoria.toLowerCase().includes(palabra)) score += 2;
        receta.etiquetas.forEach(tag => {
            if (tag.toLowerCase().includes(palabra)) score += 1;
        });
    });

    return score;
}

// Filtra el dataset completo en base al estado de filtros actual y ordena los resultados
function aplicarFiltrosYOrden() {
    const query = state.filtros.texto.toLowerCase().trim();
    const cat = state.filtros.categoria;
    const tagsSeleccionados = state.filtros.etiquetas;
    const fInicio = state.filtros.fechaInicio;
    const fFin = state.filtros.fechaFin;

    // 1. Filtrado (siempre sobre la lista original de recetas)
    state.resultadosFiltrados = recetas.filter(receta => {
        // Filtro por texto (título, categoría o etiquetas simultáneamente)
        const coincideTexto = !query ||
            receta.titulo.toLowerCase().includes(query) ||
            receta.categoria.toLowerCase().includes(query) ||
            receta.etiquetas.some(tag => tag.toLowerCase().includes(query));

        // Filtro por categoría
        const coincideCategoria = cat === 'Todos' || receta.categoria === cat;

        // Filtro por etiquetas múltiples (debe contener todas las etiquetas seleccionadas)
        const coincideTags = tagsSeleccionados.size === 0 ||
            [...tagsSeleccionados].every(tag => receta.etiquetas.includes(tag));

        // Filtro por rango de fechas de publicación
        let coincideFecha = true;
        if (fInicio) coincideFecha = coincideFecha && (receta.fecha >= fInicio);
        if (fFin) coincideFecha = coincideFecha && (receta.fecha <= fFin);

        return coincideTexto && coincideCategoria && coincideTags && coincideFecha;
    });

    // 2. Ordenamiento
    const criterio = state.orden;
    state.resultadosFiltrados.sort((a, b) => {
        if (criterio === 'relevance') {
            const relA = calcularRelevancia(a, state.filtros.texto);
            const relB = calcularRelevancia(b, state.filtros.texto);

            // Si hay relevancia calculada, ordenar de mayor a menor relevancia
            if (relA !== relB) {
                return relB - relA;
            }
            // Fallback: Si no hay texto o la relevancia es la misma, ordenar por fecha más reciente
            return new Date(b.fecha) - new Date(a.fecha);
        }

        if (criterio === 'time') {
            // Tiempo de preparación de menor a mayor
            return a.tiempo - b.tiempo;
        }

        if (criterio === 'date') {
            // Fecha más reciente primero
            return new Date(b.fecha) - new Date(a.fecha);
        }

        if (criterio === 'difficulty') {
            // Dificultad: Fácil primero, luego Media, luego Difícil
            const dificultadMapa = { "Fácil": 1, "Media": 2, "Difícil": 3 };
            return (dificultadMapa[a.dificultad] || 2) - (dificultadMapa[b.dificultad] || 2);
        }

        return 0;
    });
}

// ==========================================================================
// RENDERIZADO DE LA INTERFAZ DE USUARIO (DOM)
// ==========================================================================

// Genera dinámicamente los chips de las etiquetas únicas presentes en el dataset
function renderizarChipsEtiquetas() {
    // Obtener todas las etiquetas únicas del dataset original de recetas
    const todasEtiquetas = [...new Set(recetas.flatMap(r => r.etiquetas))].sort();

    tagChipsContainer.innerHTML = '';
    todasEtiquetas.forEach(tag => {
        const chip = document.createElement('span');
        chip.className = 'tag-chip';
        chip.textContent = tag;

        if (state.filtros.etiquetas.has(tag)) {
            chip.classList.add('active');
        }

        chip.addEventListener('click', () => {
            if (state.filtros.etiquetas.has(tag)) {
                state.filtros.etiquetas.delete(tag);
                chip.classList.remove('active');
            } else {
                state.filtros.etiquetas.add(tag);
                chip.classList.add('active');
            }

            // Cada vez que cambian los filtros, el paginado se recalcula y va a la página 1
            state.paginaActual = 1;
            ejecutarBusqueda(false); // Renderizado instantáneo
        });

        tagChipsContainer.appendChild(chip);
    });
}

// Renderiza las tarjetas de receta en el grid según la página actual
function renderizarRecetas() {
    contenedorRecetas.innerHTML = '';

    if (state.resultadosFiltrados.length === 0) {
        contenedorRecetas.classList.add('d-none');
        recetasEmpty.classList.remove('d-none');
        contadorRecetasTotal.textContent = '0 recetas';
        paginacionContainer.innerHTML = '';
        return;
    }

    contenedorRecetas.classList.remove('d-none');
    recetasEmpty.classList.add('d-none');
    contadorRecetasTotal.textContent = `${state.resultadosFiltrados.length} receta${state.resultadosFiltrados.length > 1 ? 's' : ''}`;

    // Paginación: 8 resultados por página
    const inicio = (state.paginaActual - 1) * state.recetasPorPagina;
    const fin = inicio + state.recetasPorPagina;
    const recetasPagina = state.resultadosFiltrados.slice(inicio, fin);

    recetasPagina.forEach(receta => {
        const col = document.createElement('div');
        col.className = 'col-12 col-sm-6 col-lg-4';

        // Determinar si la receta está en favoritos
        const esFavorito = state.favoritos.some(fav => fav.id === receta.id);
        const iconoCorazon = esFavorito && state.usuarioLogueado
            ? 'bi-heart-fill text-danger'
            : 'bi-heart text-muted';

        col.innerHTML = `
            <div class="card h-100 recipe-card border-0 shadow-sm overflow-hidden position-relative" data-id="${receta.id}">
                <!-- Botón de favorito flotante -->
                <button class="btn btn-light rounded-circle btn-fav-action position-absolute top-0 end-0 m-2 p-0 d-flex align-items-center justify-content-center" 
                        style="width: 34px; height: 34px; z-index: 10;" 
                        data-id="${receta.id}" 
                        data-nombre="${receta.titulo}"
                        title="Guardar en favoritos">
                    <i class="bi ${iconoCorazon} fs-5"></i>
                </button>
                
                <div class="recipe-card-img-container">
                    <img src="${receta.imagen}" alt="${receta.titulo}">
                </div>
                
                <div class="card-body p-3 d-flex flex-column justify-content-between">
                    <div>
                        <span class="badge bg-success-subtle text-success small mb-2">${receta.categoria}</span>
                        <h6 class="card-title fw-bold text-dark text-truncate mb-1" title="${receta.titulo}">
                            ${receta.titulo}
                        </h6>
                        <p class="card-text text-muted small text-truncate-2 mb-3" style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; height: 38px;">
                            ${receta.descripcion}
                        </p>
                    </div>
                    
                    <div class="d-flex justify-content-between text-secondary pt-2 border-top" style="font-size: 0.75rem;">
                        <span><i class="bi bi-clock me-1 text-success"></i>${receta.tiempo} min</span>
                        <span><i class="bi bi-bar-chart me-1 text-success"></i>${receta.dificultad}</span>
                    </div>
                </div>
            </div>
        `;

        // Agregar click a la tarjeta para abrir el detalle (excepto si hacen clic en el botón de favorito)
        col.querySelector('.recipe-card').addEventListener('click', (e) => {
            if (e.target.closest('.btn-fav-action')) return;
            abrirDetalleReceta(receta.id);
        });

        // Agregar click al botón de favorito
        col.querySelector('.btn-fav-action').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFavorito(receta.id, receta.titulo);
        });

        contenedorRecetas.appendChild(col);
    });

    renderizarPaginacion();
}

// Genera los controles de paginación
function renderizarPaginacion() {
    paginacionContainer.innerHTML = '';
    const totalPaginas = Math.ceil(state.resultadosFiltrados.length / state.recetasPorPagina);

    if (totalPaginas <= 1) return;

    const ul = document.createElement('ul');
    ul.className = 'pagination justify-content-center shadow-sm rounded-pill p-1 bg-white';

    // Botón Anterior
    const liPrev = document.createElement('li');
    liPrev.className = `page-item ${state.paginaActual === 1 ? 'disabled' : ''}`;
    liPrev.innerHTML = `
        <a class="page-link border-0 rounded-circle d-flex align-items-center justify-content-center" href="#" style="width: 38px; height: 38px;">
            <i class="bi bi-chevron-left"></i>
        </a>
    `;
    liPrev.addEventListener('click', (e) => {
        e.preventDefault();
        if (state.paginaActual > 1) {
            state.paginaActual--;
            window.scrollTo({ top: 0, behavior: 'smooth' }); // Scroll al tope de la ventana
            renderizarRecetas();
        }
    });
    ul.appendChild(liPrev);

    // Números de páginas
    for (let i = 1; i <= totalPaginas; i++) {
        const liPage = document.createElement('li');
        liPage.className = `page-item ${state.paginaActual === i ? 'active' : ''}`;
        liPage.innerHTML = `
            <a class="page-link border-0 rounded-circle d-flex align-items-center justify-content-center" href="#" style="width: 38px; height: 38px; font-weight: 500;">
                ${i}
            </a>
        `;
        liPage.addEventListener('click', (e) => {
            e.preventDefault();
            if (state.paginaActual !== i) {
                state.paginaActual = i;
                window.scrollTo({ top: 0, behavior: 'smooth' }); // Scroll al tope
                renderizarRecetas();
            }
        });
        ul.appendChild(liPage);
    }

    // Botón Siguiente
    const liNext = document.createElement('li');
    liNext.className = `page-item ${state.paginaActual === totalPaginas ? 'disabled' : ''}`;
    liNext.innerHTML = `
        <a class="page-link border-0 rounded-circle d-flex align-items-center justify-content-center" href="#" style="width: 38px; height: 38px;">
            <i class="bi bi-chevron-right"></i>
        </a>
    `;
    liNext.addEventListener('click', (e) => {
        e.preventDefault();
        if (state.paginaActual < totalPaginas) {
            state.paginaActual++;
            window.scrollTo({ top: 0, behavior: 'smooth' }); // Scroll al tope
            renderizarRecetas();
        }
    });
    ul.appendChild(liNext);

    paginacionContainer.appendChild(ul);
}

// Renderiza la sección de Historial de Búsquedas
function renderizarHistorial() {
    searchHistoryList.innerHTML = '';

    if (state.historialBusquedas.length === 0) {
        searchHistoryEmpty.classList.remove('d-none');
        return;
    }

    searchHistoryEmpty.classList.add('d-none');

    state.historialBusquedas.forEach((busqueda, index) => {
        const div = document.createElement('div');
        div.className = 'history-item';
        div.innerHTML = `
            <span class="text-truncate me-2"><i class="bi bi-search text-muted me-2"></i>${busqueda}</span>
            <button class="btn-remove-history text-danger" data-index="${index}" title="Eliminar del historial">
                <i class="bi bi-x"></i>
            </button>
        `;

        // Al hacer clic en e historial, se rellena la barra y se realiza la búsqueda
        div.addEventListener('click', (e) => {
            if (e.target.closest('.btn-remove-history')) return;
            searchInput.value = busqueda;
            headerSearchInput.value = busqueda;
            state.filtros.texto = busqueda;
            state.paginaActual = 1;
            ejecutarBusqueda(true); // Con simulación de carga
        });

        // Borrar del historial
        div.querySelector('.btn-remove-history').addEventListener('click', (e) => {
            e.stopPropagation();
            state.historialBusquedas.splice(index, 1);
            localStorage.setItem('cookly_history', JSON.stringify(state.historialBusquedas));
            renderizarHistorial();
        });

        searchHistoryList.appendChild(div);
    });
}

// Renderiza la lista de favoritos en la barra lateral derecha
function renderizarFavoritosLaterales() {
    listaFavoritosLateral.innerHTML = '';

    if (state.favoritos.length === 0) {
        listaFavoritosLateral.innerHTML = '<p class="text-muted small italic p-2 text-center bg-light rounded-3">Aún no agregaste favoritos.</p>';
        return;
    }

    state.favoritos.forEach(item => {
        const recetaData = recetas.find(r => r.id === item.id);
        const imagenReceta = recetaData ? recetaData.imagen : '';
        const categoriaReceta = recetaData ? recetaData.categoria : '';

        const div = document.createElement('div');
        div.className = "d-flex align-items-center justify-content-between p-2 border rounded-3 bg-white shadow-sm mb-1 fav-sidebar-item";
        div.style.cursor = "pointer";
        div.innerHTML = `
            <div class="d-flex align-items-center gap-2 overflow-hidden w-75">
                <img src="${imagenReceta}" alt="${item.nombre}" class="rounded object-fit-cover" style="width: 40px; height: 40px;">
                <div class="overflow-hidden">
                    <span class="fw-semibold text-truncate d-block text-dark" style="font-size:0.8rem;">${item.nombre}</span>
                    <span class="text-muted text-uppercase d-block" style="font-size:0.6rem; letter-spacing:0.5px;">${categoriaReceta}</span>
                </div>
            </div>
            <div class="d-flex align-items-center gap-2">
                <button class="btn btn-sm text-danger p-1 btn-eliminar-fav" data-id="${item.id}" title="Quitar de favoritos">
                    <i class="bi bi-heart-fill"></i>
                </button>
            </div>
        `;

        // Abrir detalle al hacer clic en el contenedor del favorito
        div.addEventListener('click', (e) => {
            if (e.target.closest('.btn-eliminar-fav')) return;
            abrirDetalleReceta(item.id);
        });

        // Quitar de favoritos haciendo clic en el corazón
        div.querySelector('.btn-eliminar-fav').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFavorito(item.id, item.nombre);
        });

        listaFavoritosLateral.appendChild(div);
    });
}

// FLUJO Y EVENTOS

// Aplica filtros, ordena y renderiza, opcionalmente simulando una carga lenta
function ejecutarBusqueda(conSimulacion = false) {
    aplicarFiltrosYOrden();

    if (conSimulacion) {
        // Activar vista skeleton
        contenedorRecetas.classList.add('d-none');
        recetasEmpty.classList.add('d-none');
        recetasSkeleton.classList.remove('d-none');

        // Deshabilitar botones de búsqueda
        const btnMain = searchForm.querySelector('button');
        const btnHeader = document.querySelector('.search-bar-header button');
        if (btnMain) btnMain.disabled = true;
        if (btnHeader) btnHeader.disabled = true;

        setTimeout(() => {
            // Ocultar skeleton
            recetasSkeleton.classList.add('d-none');

            // Renderizar resultados reales
            renderizarRecetas();

            // Rehabilitar botones de búsqueda
            if (btnMain) btnMain.disabled = false;
            if (btnHeader) btnHeader.disabled = false;
        }, 600); // 600ms de retraso simulado
    } else {
        renderizarRecetas();
    }
}

// Guarda la búsqueda en el historial
function guardarEnHistorial(texto) {
    const busqueda = texto.trim();
    if (!busqueda) return;

    // Evitar duplicados
    state.historialBusquedas = state.historialBusquedas.filter(item =>
        item.toLowerCase() !== busqueda.toLowerCase()
    );

    // Insertar al inicio
    state.historialBusquedas.unshift(busqueda);

    // Limitar a los 10 últimos
    if (state.historialBusquedas.length > 10) {
        state.historialBusquedas.pop();
    }

    localStorage.setItem('saborfinder_history', JSON.stringify(state.historialBusquedas));
    renderizarHistorial();
}

// Agrega o quita una receta de los favs (con login)
function toggleFavorito(id, nombre) {
    if (!state.usuarioLogueado) {
        loginModalInstance.show();
        return;
    }

    const index = state.favoritos.findIndex(fav => fav.id === id);

    if (index === -1) {
        state.favoritos.push({ id, nombre });
    } else {
        state.favoritos.splice(index, 1);
    }

    localStorage.setItem('saborfinder_favs', JSON.stringify(state.favoritos));
    localStorage.setItem(`saborfinder_favs_${state.usuarioLogueado.toLowerCase()}`, JSON.stringify(state.favoritos));

    // Actualizar la interfaz
    actualizarInterfazUsuario();
}

// Abre el modal de detalles de la receta seleccionada
function abrirDetalleReceta(id) {
    const receta = recetas.find(r => r.id === id);
    if (!receta) return;

    state.recetaSeleccionada = receta;

    // Cargar datos en el modal
    detailImage.src = receta.imagen;
    detailImage.alt = receta.titulo;
    recipeDetailLabel.textContent = receta.titulo;

    // Crear badges
    detailBadges.innerHTML = `
        <span class="badge bg-success rounded-pill px-3 py-1.5 fs-7"><i class="bi bi-grid me-1"></i>${receta.categoria}</span>
        <span class="badge bg-warning text-dark rounded-pill px-3 py-1.5 fs-7"><i class="bi bi-bar-chart me-1"></i>${receta.dificultad}</span>
        <span class="badge bg-info text-dark rounded-pill px-3 py-1.5 fs-7"><i class="bi bi-clock me-1"></i>${receta.tiempo} min</span>
        <span class="badge bg-secondary rounded-pill px-3 py-1.5 fs-7"><i class="bi bi-calendar3 me-1"></i>${receta.fecha}</span>
    `;

    detailDescription.textContent = receta.descripcion;

    // Cargar Ingredientes
    detailIngredients.innerHTML = '';
    receta.ingredientes.forEach(ing => {
        const li = document.createElement('li');
        li.className = 'list-group-item bg-transparent py-2 border-bottom-0 d-flex align-items-start px-0';
        li.innerHTML = `<i class="bi bi-check2-circle text-success me-2 mt-1"></i> <span>${ing}</span>`;
        detailIngredients.appendChild(li);
    });

    // Cargar Preparación
    detailInstructions.textContent = receta.contenido;

    // Cargar link externo de búsqueda en Google
    detailShareLink.href = `https://www.google.com/search?q=receta+${encodeURIComponent(receta.titulo)}`;

    // Cargar Notas Personales
    noteSaveSuccess.classList.add('d-none');
    if (state.usuarioLogueado) {
        noteLoginAlert.classList.add('d-none');
        noteEditorContainer.classList.remove('d-none');

        // Obtener la nota si ya existe
        const notaExistente = state.notas[id] || '';
        recipeNoteInput.value = notaExistente;
    } else {
        noteLoginAlert.classList.remove('d-none');
        noteEditorContainer.classList.add('d-none');
        recipeNoteInput.value = '';
    }

    detailModalInstance.show();
}

// Guarda la nota escrita en el modal de detalles
function guardarNotaReceta() {
    if (!state.usuarioLogueado || !state.recetaSeleccionada) return;

    const id = state.recetaSeleccionada.id;
    const nota = recipeNoteInput.value.trim();

    if (nota) {
        state.notas[id] = nota;
    } else {
        delete state.notas[id];
    }

    localStorage.setItem('saborfinder_notes', JSON.stringify(state.notas));
    localStorage.setItem(`saborfinder_notes_${state.usuarioLogueado.toLowerCase()}`, JSON.stringify(state.notas));

    // Mostrar feedback visual
    noteSaveSuccess.classList.remove('d-none');
    setTimeout(() => {
        noteSaveSuccess.classList.add('d-none');
    }, 2000);

    // Actualizar interfaz lateral (contadores, etc.)
    actualizarInterfazUsuario();
}

// Actualiza el estado visual del panel de usuario y favoritos
function actualizarInterfazUsuario() {
    if (state.usuarioLogueado) {
        // Modificar header
        btnLoginTrigger.classList.add('d-none');
        userLoggedTop.classList.remove('d-none');
        userLoggedTop.classList.add('d-flex');
        usernameTop.textContent = state.usuarioLogueado;

        // Modificar panel derecho (Perfil activo)
        sidePanelLoggedOut.classList.add('d-none');
        sidePanelLoggedIn.classList.remove('d-none');
        profileName.textContent = state.usuarioLogueado;

        // Contadores
        badgeFavsSidebar.style.display = 'block';
        badgeFavsSidebar.textContent = state.favoritos.length;
        statFavsCount.textContent = state.favoritos.length;

        const cantNotas = Object.values(state.notes || state.notas).filter(n => n.trim() !== '').length;
        statNotesCount.textContent = cantNotas;

        renderizarFavoritosLaterales();
    } else {
        // Vista pública
        btnLoginTrigger.classList.remove('d-none');
        userLoggedTop.classList.add('d-none');
        userLoggedTop.classList.remove('d-flex');

        sidePanelLoggedOut.classList.remove('d-none');
        sidePanelLoggedIn.classList.add('d-none');

        badgeFavsSidebar.style.display = 'none';
    }

    // Refrescar corazones rojos/grises en la grilla principal de recetas
    const botonesCard = document.querySelectorAll('.btn-fav-action');
    botonesCard.forEach(btn => {
        const id = btn.getAttribute('data-id');
        const icono = btn.querySelector('i');
        const esFav = state.favoritos.some(fav => fav.id === id);

        if (state.usuarioLogueado && esFav) {
            icono.className = 'bi bi-heart-fill text-danger fs-5';
        } else {
            icono.className = 'bi bi-heart text-muted fs-5';
        }
    });
}

// Limpia todos los filtros
function limpiarTodosLosFiltros() {
    searchInput.value = '';
    headerSearchInput.value = '';
    state.filtros.texto = '';
    state.filtros.categoria = 'Todos';
    state.filtros.etiquetas.clear();
    state.filtros.fechaInicio = '';
    state.filtros.fechaFin = '';

    filterDateStart.value = '';
    filterDateEnd.value = '';
    sortSelect.value = 'relevance';
    state.orden = 'relevance';

    // Restablecer estilos de chips de categorías en el DOM
    const categoryChips = document.querySelectorAll('.category-chip');
    categoryChips.forEach(chip => {
        if (chip.getAttribute('data-category') === 'Todos') {
            chip.classList.add('active');
        } else {
            chip.classList.remove('active');
        }
    });

    state.paginaActual = 1;

    // Generar de nuevo chips y grilla vaciando filtros
    renderizarChipsEtiquetas();
    ejecutarBusqueda(false);
}

// ASIGNACIÓN DE EVENTOS

// Evento Submit en Formulario de Búsqueda Principal
searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = searchInput.value.trim();
    headerSearchInput.value = query;
    state.filtros.texto = query;
    state.paginaActual = 1;
    guardarEnHistorial(query);
    ejecutarBusqueda(true); // Simulación de carga activa
});

// Evento al presionar Enter en buscador de cabecera
headerSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        const query = headerSearchInput.value.trim();
        searchInput.value = query;
        state.filtros.texto = query;
        state.paginaActual = 1;
        guardarEnHistorial(query);
        ejecutarBusqueda(true); // Simulación de carga activa
    }
});

// Eventos de Filtro por Categoría
categoriesContainer.addEventListener('click', (e) => {
    const chip = e.target.closest('.category-chip');
    if (!chip) return;

    // Actualizar selección
    document.querySelectorAll('.category-chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');

    state.filtros.categoria = chip.getAttribute('data-category');
    state.paginaActual = 1;
    ejecutarBusqueda(false); // Directo/Sin retardo
});

// Eventos de Fecha de Inicio y Fin
filterDateStart.addEventListener('change', (e) => {
    state.filtros.fechaInicio = e.target.value;
    state.paginaActual = 1;
    ejecutarBusqueda(false);
});

filterDateEnd.addEventListener('change', (e) => {
    state.filtros.fechaFin = e.target.value;
    state.paginaActual = 1;
    ejecutarBusqueda(false);
});

// Selector de Criterio de Ordenamiento
sortSelect.addEventListener('change', (e) => {
    state.orden = e.target.value;
    ejecutarBusqueda(false);
});

// Limpieza de filtros
btnClearFilters.addEventListener('click', limpiarTodosLosFiltros);
btnEmptyClear.addEventListener('click', limpiarTodosLosFiltros);

// Clics en enlaces laterales (Inicio / Favoritos)
navBtnHome.addEventListener('click', () => {
    document.getElementById('nav-btn-home').classList.add('active', 'bg-success', 'text-white');
    document.getElementById('nav-btn-home').classList.remove('text-secondary');
    document.getElementById('nav-btn-favs').classList.remove('active', 'bg-success', 'text-white');
    document.getElementById('nav-btn-favs').classList.add('text-secondary');
    limpiarTodosLosFiltros();
});

navBtnFavs.addEventListener('click', () => {
    if (!state.usuarioLogueado) {
        loginModalInstance.show();
        return;
    }

    document.getElementById('nav-btn-favs').classList.add('active', 'bg-success', 'text-white');
    document.getElementById('nav-btn-favs').classList.remove('text-secondary');
    document.getElementById('nav-btn-home').classList.remove('active', 'bg-success', 'text-white');
    document.getElementById('nav-btn-home').classList.add('text-secondary');

    // Filtrar para mostrar solo los favs en la grilla principal
    const favIds = state.favoritos.map(f => f.id);
    state.resultadosFiltrados = recetas.filter(r => favIds.includes(r.id));
    state.paginaActual = 1;
    resultadosTitulo.textContent = "Mis Recetas Favoritas";
    renderizarRecetas();
});

/* ==========================================================================
   AUTENTICACIÓN (LOGIN Y REGISTRO SIMULADOS)
   ========================================================================== */

// Gestión de Inicio y Cierre de Sesión
if (btnLoginTrigger) btnLoginTrigger.addEventListener('click', () => loginModalInstance.show());
if (btnLoginSidebar) btnLoginSidebar.addEventListener('click', () => loginModalInstance.show());

if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const nombre = loginUsername.value.trim();
        const password = loginPassword.value;
        const mensaje = document.getElementById('mensaje');

        if (!nombre || !password) return;

        const usuarios = obtenerUsuarios();
        const usuarioEncontrado = usuarios.find(u => u.username.toLowerCase() === nombre.toLowerCase() && u.password === password);

        if (usuarioEncontrado) {
            mensaje.textContent = '';
            state.usuarioLogueado = usuarioEncontrado.username;
            localStorage.setItem('saborfinder_user', usuarioEncontrado.username);

            // Cargar favoritos y notas del usuario
            state.favoritos = JSON.parse(localStorage.getItem(`saborfinder_favs_${usuarioEncontrado.username.toLowerCase()}`)) || [];
            state.notas = JSON.parse(localStorage.getItem(`saborfinder_notes_${usuarioEncontrado.username.toLowerCase()}`)) || {};

            loginModalInstance.hide();
            loginUsername.value = '';
            loginPassword.value = '';

            actualizarInterfazUsuario();
            ejecutarBusqueda(false);
        } else {
            mensaje.textContent = 'Usuario o contraseña incorrectos.';
            mensaje.className = 'text-danger mt-3 text-center';
        }
    });
}

if (btnLogout) {
    btnLogout.addEventListener('click', () => {
        state.usuarioLogueado = null;
        state.favoritos = [];
        state.notas = {};
        localStorage.removeItem('saborfinder_user');

        actualizarInterfazUsuario();

        // Resetear a Inicio si estaba en sección favoritos
        if (navBtnFavs && navBtnFavs.classList.contains('active')) {
            navBtnHome.click();
        } else {
            ejecutarBusqueda(false);
        }
    });
}

// Recuperación de Contraseña Simulada
if (forgotPasswordForm) {
    forgotPasswordForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const emailVal = forgotPasswordEmail.value.trim().toLowerCase();
        const usuarios = obtenerUsuarios();
        const usuarioEncontrado = usuarios.find(u => u.email.toLowerCase() === emailVal);

        if (usuarioEncontrado) {
            mensajeForgot.textContent = `[SIMULADO] Instrucciones enviadas a ${usuarioEncontrado.email}.\nTu contraseña es: "${usuarioEncontrado.password}"`;
            mensajeForgot.className = 'text-success mt-3 text-center small fw-semibold';
            forgotPasswordEmail.value = '';
        } else {
            mensajeForgot.textContent = 'El correo electrónico no coincide con ningún usuario registrado.';
            mensajeForgot.className = 'text-danger mt-3 text-center small';
        }
    });
}

// Registro de Usuario Simulado
if (registerForm) {
    registerForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const usernameVal = registerUsername.value.trim();
        const emailVal = registerEmail.value.trim();
        const passwordVal = registerPassword.value;
        const confirmPasswordVal = registerConfirmPassword.value;

        if (passwordVal !== confirmPasswordVal) {
            mensajeRegister.textContent = 'Las contraseñas no coinciden.';
            return;
        }

        const usuarios = obtenerUsuarios();

        // Validar si el usuario ya existe
        const usuarioExiste = usuarios.some(u => u.username.toLowerCase() === usernameVal.toLowerCase());
        if (usuarioExiste) {
            mensajeRegister.textContent = 'El nombre de usuario ya está en uso.';
            return;
        }

        // Validar si el email ya existe
        const emailExiste = usuarios.some(u => u.email.toLowerCase() === emailVal.toLowerCase());
        if (emailExiste) {
            mensajeRegister.textContent = 'El correo electrónico ya está registrado.';
            return;
        }

        // Guardar nuevo usuario
        const nuevoUsuario = {
            username: usernameVal,
            email: emailVal,
            password: passwordVal
        };
        guardarUsuario(nuevoUsuario);

        // Limpiar campos de registro
        registerUsername.value = '';
        registerEmail.value = '';
        registerPassword.value = '';
        registerConfirmPassword.value = '';
        mensajeRegister.textContent = '';

        alert(`¡Registro exitoso!\nUsuario "${nuevoUsuario.username}" registrado. Ya puedes iniciar sesión.`);

        // Cerrar modal de registro y abrir modal de login con el nombre pre-llenado
        registerModalInstance.hide();
        loginUsername.value = nuevoUsuario.username;
        loginPassword.value = '';
        document.getElementById('mensaje').textContent = '';

        // Pequeño retardo para dar tiempo a la animación de cierre antes de abrir el login
        setTimeout(() => {
            loginModalInstance.show();
        }, 400);
    });
}

// Guardar Notas
if (btnSaveNote) btnSaveNote.addEventListener('click', guardarNotaReceta);

// INICIALIZACIÓN
document.addEventListener('DOMContentLoaded', () => {
    // Instanciar los modales nativos de Bootstrap
    loginModalInstance = bootstrap.Modal.getOrCreateInstance(document.getElementById('loginModal'));
    detailModalInstance = bootstrap.Modal.getOrCreateInstance(document.getElementById('recipeDetailModal'));
    forgotPasswordModalInstance = bootstrap.Modal.getOrCreateInstance(document.getElementById('forgotPasswordModal'));
    registerModalInstance = bootstrap.Modal.getOrCreateInstance(document.getElementById('registerModal'));

    // Limpiar mensajes y campos al abrir modales
    const loginModalEl = document.getElementById('loginModal');
    if (loginModalEl) {
        loginModalEl.addEventListener('show.bs.modal', () => {
            document.getElementById('mensaje').textContent = '';
            if (loginPassword) loginPassword.value = '';
        });
    }

    const forgotPasswordModalEl = document.getElementById('forgotPasswordModal');
    if (forgotPasswordModalEl) {
        forgotPasswordModalEl.addEventListener('show.bs.modal', () => {
            if (mensajeForgot) mensajeForgot.textContent = '';
            if (forgotPasswordEmail) forgotPasswordEmail.value = '';
        });
    }

    const registerModalEl = document.getElementById('registerModal');
    if (registerModalEl) {
        registerModalEl.addEventListener('show.bs.modal', () => {
            if (mensajeRegister) mensajeRegister.textContent = '';
            if (registerUsername) registerUsername.value = '';
            if (registerEmail) registerEmail.value = '';
            if (registerPassword) registerPassword.value = '';
            if (registerConfirmPassword) registerConfirmPassword.value = '';
        });
    }

    // Inicializar renders
    renderizarChipsEtiquetas();
    renderizarHistorial();

    // Ejecutar búsqueda por defecto
    ejecutarBusqueda(false);

    // Cargar perfil
    actualizarInterfazUsuario();
});