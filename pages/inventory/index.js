// =========================================
// NEKKO OS
// ESTOQUE
// =========================================

let context = null;

let inventoryProducts = [];
let editingProductId = null;
const pageSize = 24;
let currentPage = 1;
let pageCount = 1;
let searchTimer;
let request;
let inventoryStores = [];
let canManageInventory = false;

const inventoryElement = id => document.getElementById(id);
const inventoryNumber = new Intl.NumberFormat("pt-BR");

// =========================================
// INICIALIZAÇÃO
// =========================================

document.addEventListener(
    "DOMContentLoaded",
    async () => {

        try {

            // ---------------------------------
            // Contexto
            // ---------------------------------

            const result =
                await Bootstrap.init();


            if (
                result.status !== "READY"
            ) {

                window.location.href =
                    "../login/login.html";

                return;

            }


            context =
                result.context;


            canManageInventory = context.membership?.role === Roles.CEO || context.role === Roles.CEO;
            if (!canManageInventory && (!context.store?.id || !context.permissions?.includes("inventory.view"))) {
                alert("Sua conta não tem permissão para visualizar o estoque.");
                window.location.href = "../menu/index.html";
                return;
            }

            inventoryElement("newProductButton").hidden = !canManageInventory;
            await setupInventoryStoreFilter();
            setupInventoryControls();
            if (canManageInventory) setupProductModal();
            await loadInventory();

            // ---------------------------------
            // Ícones
            // ---------------------------------

            if (
                window.lucide
            ) {

                lucide.createIcons();

            }

        }

        catch (error) {

            console.error(
                "Erro ao iniciar estoque:",
                error
            );

            alert(
                error.message
            );

        }

    }
);


// =========================================
// LOJA
// =========================================

function setInventoryLoading(loading) {
    const container = inventoryElement("productsContainer");
    container.setAttribute("aria-busy", String(loading));
    container.inert = loading;
    inventoryElement("inventoryPrevious").disabled = loading || currentPage <= 1;
    inventoryElement("inventoryNext").disabled = loading || currentPage >= pageCount;
}

function showInventoryState(message) {
    const panel = document.createElement("p");
    panel.className = "inventory-empty";
    panel.textContent = message;
    inventoryElement("productsContainer").replaceChildren(panel);
}

async function loadInventory() {
    clearTimeout(searchTimer);
    request?.abort();
    const controller = new AbortController();
    request = controller;

    const storeId = inventoryElement("inventoryStoreFilter").value || null;
    const term = inventoryElement("productSearch").value.trim();
    const requestedPage = currentPage;
    inventoryElement("storeName").textContent =
        storeId ? (inventoryStores.find(store => store.id === storeId)?.name || "Loja") : "Todas as lojas";
    inventoryElement("inventoryStatus").textContent = "Carregando produtos…";
    inventoryElement("inventoryRetry").hidden = true;
    setInventoryLoading(true);

    try {
        const { data, error } = await supabaseClient.rpc("get_inventory_page", {
            p_company: context.company.id, p_store: storeId, p_search: term, p_page: requestedPage
        }).abortSignal(controller.signal);
        if (request !== controller || controller.signal.aborted) return;
        if (error) throw error;

        const matched = Number(data.matched);
        pageCount = Math.max(1, Math.ceil(matched / pageSize));
        if (requestedPage > pageCount) {
            currentPage = pageCount;
            return await loadInventory();
        }

        inventoryProducts = data.items;
        inventoryElement("totalProducts").textContent = inventoryNumber.format(data.products);
        inventoryElement("totalQuantity").textContent = inventoryNumber.format(data.quantity);
        inventoryElement("totalStockValue").textContent = formatCurrency(data.stockValue);
        inventoryElement("productCount").textContent = `${inventoryNumber.format(matched)} ${matched === 1 ? "produto" : "produtos"}`;
        inventoryElement("inventoryPage").textContent = `Página ${currentPage} de ${pageCount}`;
        inventoryElement("inventoryPager").hidden = pageCount <= 1;

        if (inventoryProducts.length) {
            inventoryElement("productsContainer").innerHTML = inventoryProducts.map(createProductCard).join("");
            window.lucide?.createIcons();
        } else {
            showInventoryState(term ? "Nenhum produto encontrado para essa busca." : "Nenhum produto cadastrado nesta seleção.");
        }
        const first = (requestedPage - 1) * pageSize + 1;
        inventoryElement("inventoryStatus").textContent = matched
            ? `Exibindo ${first}–${first + inventoryProducts.length - 1} de ${inventoryNumber.format(matched)}`
            : "0 produtos para exibir";
    } catch (error) {
        if (request !== controller || controller.signal.aborted) return;
        console.error("Erro ao carregar estoque:", error);
        inventoryProducts = [];
        pageCount = 1;
        inventoryElement("inventoryPager").hidden = true;
        for (const id of ["totalProducts", "totalQuantity", "totalStockValue", "productCount"]) {
            inventoryElement(id).textContent = "—";
        }
        showInventoryState("Não foi possível carregar o estoque.");
        inventoryElement("inventoryStatus").textContent = "Falha ao carregar produtos.";
        inventoryElement("inventoryRetry").hidden = false;
    } finally {
        if (request === controller) setInventoryLoading(false);
    }
}

function reloadInventorySelection() {
    currentPage = 1;
    inventoryProducts = [];
    showInventoryState("Carregando estoque…");
    for (const id of ["totalProducts", "totalQuantity", "totalStockValue", "productCount"]) {
        inventoryElement(id).textContent = "—";
    }
    return loadInventory();
}

function setupInventoryControls() {
    inventoryElement("productSearch").addEventListener("input", () => {
        clearTimeout(searchTimer);
        request?.abort();
        setInventoryLoading(true);
        searchTimer = setTimeout(reloadInventorySelection, 280);
    });
    inventoryElement("inventoryStoreFilter").addEventListener("change", reloadInventorySelection);
    inventoryElement("inventoryRetry").addEventListener("click", loadInventory);
    inventoryElement("inventoryPrevious").addEventListener("click", () => {
        if (currentPage > 1) {
            currentPage -= 1;
            loadInventory();
        }
    });
    inventoryElement("inventoryNext").addEventListener("click", () => {
        if (currentPage < pageCount) {
            currentPage += 1;
            loadInventory();
        }
    });
}

function createProductCard(
    product
) {

    const quantity =
        Number(
            product.quantity || 0
        );


    const cost =
        Number(
            product.cost_price || 0
        );


    const minimum =
        Number(
            product.min_sale_price || 0
        );


    const stockValue =
        quantity * cost;


    let stockStatus =
        "Estoque normal";


    let stockClass =
        "text-green-400";


    if (
        quantity === 0
    ) {

        stockStatus =
            "Sem estoque";

        stockClass =
            "text-red-400";

    }

    else if (
        quantity <= 3
    ) {

        stockStatus =
            "Estoque baixo";

        stockClass =
            "text-yellow-400";

    }


    return `

        <article
            class="
                inventory-product
            "
        >

            <div
                class="
                    flex
                    items-start
                    justify-between
                    gap-4
                "
            >

                <div>

                    <h3
                        class="
                            text-lg
                            font-semibold
                        "
                    >

                        ${escapeHtml(
                            product.name
                        )}

                    </h3>


                    <p
                        class="
                            text-sm
                            text-slate-500
                            mt-1
                        "
                    >

                        ${escapeHtml(
                            inventoryStores.find(store => store.id === product.store_id)?.name ||
                            "Loja"
                        )}

                    </p>

                </div>


                <span
                    class="
                        ${stockClass}
                        text-xs
                        font-semibold
                        whitespace-nowrap
                    "
                >

                    ${stockStatus}

                </span>

            </div>


            <div
                class="
                    border-t
                    border-[#29322C]
                    my-5
                "
            ></div>


            <div
                class="
                    grid
                    grid-cols-2
                    gap-4
                "
            >

                <div>

                    <p
                        class="
                            text-xs
                            text-slate-500
                        "
                    >
                        Quantidade
                    </p>


                    <p
                        class="
                            text-xl
                            font-bold
                            mt-1
                        "
                    >
                        ${quantity}
                    </p>

                </div>


                <div>

                    <p
                        class="
                            text-xs
                            text-slate-500
                        "
                    >
                        Custo
                    </p>


                    <p
                        class="
                            text-xl
                            font-bold
                            mt-1
                        "
                    >
                        ${formatCurrency(
                            cost
                        )}
                    </p>

                </div>


                <div>

                    <p
                        class="
                            text-xs
                            text-slate-500
                        "
                    >
                        Venda mínima
                    </p>


                    <p
                        class="
                            text-lg
                            font-semibold
                            mt-1
                        "
                    >
                        ${formatCurrency(
                            minimum
                        )}
                    </p>

                </div>


                <div>

                    <p
                        class="
                            text-xs
                            text-slate-500
                        "
                    >
                        Valor em estoque
                    </p>


                    <p
                        class="
                            text-lg
                            font-semibold
                            mt-1
                        "
                    >
                        ${formatCurrency(
                            stockValue
                        )}
                    </p>

                </div>

            </div>

            ${canManageInventory ? `
                        

            <div
                class="
                    flex
                    items-center
                    gap-3
                    mt-5
                    pt-5
                    border-t
                    border-[#29322C]
                "
            >

                <button
                    type="button"
                    class="
                        flex-1
                        inline-flex
                        items-center
                        justify-center
                        gap-2
                        px-4
                        py-2.5
                        rounded-xl
                        border
                        border-[#29322C]
                        text-slate-300
                        hover:bg-white/5
                        hover:text-white
                        transition
                    "
                    onclick="editProduct('${product.id}')"
                >

                    <i
                        data-lucide="pencil"
                        class="w-4 h-4"
                    ></i>

                    Editar

                </button>


                <button
                    type="button"
                    class="
                        flex-1
                        inline-flex
                        items-center
                        justify-center
                        gap-2
                        px-4
                        py-2.5
                        rounded-xl
                        border
                        border-red-500/20
                        text-red-400
                        hover:bg-red-500/10
                        hover:border-red-500/40
                        transition
                    "
                    onclick="deleteProduct('${product.id}')"
                >

                    <i
                        data-lucide="trash-2"
                        class="w-4 h-4"
                    ></i>

                    Excluir

                </button>

            </div>

            ` : ""}

        </article>

    `;

}


// =========================================
// MOEDA
// =========================================

function formatCurrency(
    value
) {

    return Number(
        value || 0
    ).toLocaleString(
        "pt-BR",
        {
            style: "currency",
            currency: "BRL"
        }
    );

}


// =========================================
// SEGURANÇA HTML
// =========================================

function escapeHtml(
    value
) {

    return String(
        value ?? ""
    )
        .replace(
            /&/g,
            "&amp;"
        )
        .replace(
            /</g,
            "&lt;"
        )
        .replace(
            />/g,
            "&gt;"
        )
        .replace(
            /"/g,
            "&quot;"
        )
        .replace(
            /'/g,
            "&#039;"
        );

}

// =========================================
// FILTRO DE LOJAS
// =========================================

async function setupInventoryStoreFilter() {
    const filter = inventoryElement("inventoryStoreFilter");
    inventoryStores = canManageInventory
        ? await Api.getStores(context.company.id)
        : [context.store];

    const options = inventoryStores.map(store => new Option(store.name, store.id));
    const allStores = canManageInventory;
    filter.replaceChildren(...(allStores ? [new Option("Todas as lojas", ""), ...options] : options));
    if (context.store?.id) filter.value = context.store.id;
    filter.disabled = !canManageInventory || options.length === 0;
}

// =========================================
// MODAL DE PRODUTO
// =========================================

function setupProductModal() {

    const modal =
        document.getElementById(
            "productModal"
        );


    const openButton =
        document.getElementById(
            "newProductButton"
        );


    const closeButton =
        document.getElementById(
            "closeProductModal"
        );


    const cancelButton =
        document.getElementById(
            "cancelProductButton"
        );


    const productForm =
        document.getElementById(
            "productForm"
        );


    // ---------------------------------
    // Abrir
    // ---------------------------------

    openButton.addEventListener(
        "click",
        async () => {

            await openProductModal();

        }
    );


    // ---------------------------------
    // Fechar
    // ---------------------------------

    closeButton.addEventListener(
        "click",
        () => {

            closeProductModal();

        }
    );


    cancelButton.addEventListener(
        "click",
        () => {

            closeProductModal();

        }
    );


    // ---------------------------------
    // Salvar produto
    // ---------------------------------

    productForm.addEventListener(
        "submit",
        async event => {

            event.preventDefault();

            await saveProduct();

        }
    );


    // ---------------------------------
    // Fechar clicando fora
    // ---------------------------------

    modal.addEventListener(
        "click",
        event => {

            if (
                event.target === modal
            ) {

                closeProductModal();

            }

        }
    );

}


// =========================================
// ABRIR MODAL
// =========================================

async function openProductModal() {

    const modal =
        document.getElementById(
            "productModal"
        );


    const storeSelect =
        document.getElementById(
            "productStore"
        );


    const message =
        document.getElementById(
            "productFormMessage"
        );


    // ---------------------------------
    // Limpar formulário
    // ---------------------------------

    editingProductId = null;

    document
        .getElementById(
            "productForm"
        )
        .reset();


    message.classList.add(
        "hidden"
    );


    message.textContent = "";


    // ---------------------------------
    // Abrir visualmente
    // ---------------------------------

    modal.classList.remove(
        "hidden"
    );

    modal.classList.add(
        "flex"
    );


    // ---------------------------------
    // Carregar lojas
    // ---------------------------------

    await loadProductStores();


    // ---------------------------------
    // Selecionar loja atual
    // ---------------------------------

    const selectedStore = inventoryElement("inventoryStoreFilter").value;
    if (selectedStore) storeSelect.value = selectedStore;

}


// =========================================
// FECHAR MODAL
// =========================================

function closeProductModal() {

    const modal =
        document.getElementById(
            "productModal"
        );


    modal.classList.add(
        "hidden"
    );

    modal.classList.remove(
        "flex"
    );

}


// =========================================
// CARREGAR LOJAS
// =========================================

async function loadProductStores() {

    const storeSelect =
        document.getElementById(
            "productStore"
        );


    try {

        const stores =
            inventoryStores;


        storeSelect.innerHTML = "";


        // ---------------------------------
        // Nenhuma loja
        // ---------------------------------

        if (
            !stores ||
            stores.length === 0
        ) {

            storeSelect.innerHTML = `
                <option value="">
                    Nenhuma loja cadastrada
                </option>
            `;

            return;

        }


        // ---------------------------------
        // Opções
        // ---------------------------------

        stores.forEach(
            store => {

                const option =
                    document.createElement(
                        "option"
                    );


                option.value =
                    store.id;


                option.textContent =
                    store.name;


                storeSelect.appendChild(
                    option
                );

            }
        );

    }

    catch (error) {

        console.error(
            "Erro ao carregar lojas:",
            error
        );


        storeSelect.innerHTML = `
            <option value="">
                Erro ao carregar lojas
            </option>
        `;

    }

}


// =========================================
// SALVAR / RECEBER PRODUTO
// =========================================

async function saveProduct() {

    const nameInput =
        document.getElementById(
            "productName"
        );


    const storeInput =
        document.getElementById(
            "productStore"
        );


    const quantityInput =
        document.getElementById(
            "productQuantity"
        );


    const costInput =
        document.getElementById(
            "productCost"
        );


    const minSaleInput =
        document.getElementById(
            "productMinSale"
        );


    const saveButton =
        document.getElementById(
            "saveProductButton"
        );


    // ---------------------------------
    // Dados
    // ---------------------------------

    const name =
        nameInput.value.trim();


    const storeId =
        storeInput.value;


    const quantity =
        Number(
            quantityInput.value
        );


    const costPrice =
        Number(
            costInput.value
        );


    const minSalePrice =
        Number(
            minSaleInput.value
        );


    // ---------------------------------
    // Validação
    // ---------------------------------

    if (!name) {

        showProductMessage(
            "Informe o nome do produto.",
            "error"
        );

        return;

    }


    if (!storeId) {

        showProductMessage(
            "Selecione uma loja.",
            "error"
        );

        return;

    }


    if (
        !Number.isInteger(quantity) ||
        quantity <= 0
    ) {

        showProductMessage(
            "A quantidade deve ser maior que zero.",
            "error"
        );

        return;

    }


    if (
        !Number.isFinite(costPrice) ||
        costPrice < 0
    ) {

        showProductMessage(
            "Informe um valor de entrada válido.",
            "error"
        );

        return;

    }


    if (
        !Number.isFinite(minSalePrice) ||
        minSalePrice < 0
    ) {

        showProductMessage(
            "Informe uma venda mínima válida.",
            "error"
        );

        return;

    }


    // ---------------------------------
    // Estado do botão
    // ---------------------------------

    const originalText =
        saveButton.textContent;


    saveButton.disabled = true;

    saveButton.textContent =
        "Salvando...";


    try {


        // ---------------------------------
        // MODO EDIÇÃO
        // ---------------------------------

        console.log(
            "MODO DO FORMULÁRIO:",
            editingProductId !== null
                ? "EDIÇÃO"
                : "RECEBER PRODUTO",
            editingProductId
        );
        
        if (editingProductId !== null) {
        
            const updatedProduct =
                await Api.updateInventoryProduct(
                    editingProductId,
                    {
                        name:
                            name,
        
                        store_id:
                            storeId,
        
                        quantity:
                            quantity,
        
                        cost_price:
                            costPrice,
        
                        min_sale_price:
                            minSalePrice,
        
                        updated_at:
                            new Date().toISOString()
                    }
                );
        
        
            // Atualiza o produto em memória
            inventoryProducts =
                inventoryProducts.map(
                    product =>
                        product.id === editingProductId
                            ? updatedProduct
                            : product
                );
        
        
            // Fecha o modal
            closeProductModal();
        
        
            // Sai do modo edição
            editingProductId = null;
        
        
            // Atualiza o estoque
            await loadInventory();
        
        
            return;
        
        }
        
        // ---------------------------------
        // Procurar produto existente
        // ---------------------------------

        const { data: existingProduct, error: lookupError } = await supabaseClient.rpc(
            "find_inventory_product", { p_company: context.company.id, p_store: storeId, p_name: name }
        );
        if (lookupError) throw lookupError;

        let product;


        // ---------------------------------
        // PRODUTO EXISTENTE
        // ---------------------------------

        if (
            existingProduct
        ) {

            const newQuantity =
                Number(
                    existingProduct.quantity || 0
                ) + quantity;


            product =
                await Api.updateInventoryProduct(
                    existingProduct.id,
                    {
                        quantity:
                            newQuantity,

                        cost_price:
                            costPrice,

                        min_sale_price:
                            minSalePrice,

                        updated_at:
                            new Date().toISOString()
                    }
                );

        }


        // ---------------------------------
        // NOVO PRODUTO
        // ---------------------------------

        else {

            product =
                await Api.createInventoryProduct({

                    company_id:
                        context.company.id,

                    store_id:
                        storeId,

                    name:
                        name,

                    cost_price:
                        costPrice,

                    min_sale_price:
                        minSalePrice,

                    quantity:
                        quantity,

                    active:
                        true

                });

        }


        // ---------------------------------
        // REGISTRAR MOVIMENTAÇÃO
        // ---------------------------------

        await Api.createInventoryMovement({

            company_id:
                context.company.id,

            store_id:
                storeId,

            product_id:
                product.id,

            movement_type:
                "entry",

            quantity:
                quantity,

            unit_cost:
                costPrice,

            sale_price:
                null,

            sale_id:
                null,

            created_by:
                context.user?.id || null

        });


        // ---------------------------------
        // Sucesso
        // ---------------------------------

        closeProductModal();


        await loadInventory();


    }

    catch (error) {

        console.error(
            "Erro ao receber produto:",
            error
        );


        showProductMessage(
            error.message ||
            "Não foi possível salvar o produto.",
            "error"
        );

    }


    finally {

        saveButton.disabled =
            false;

        saveButton.textContent =
            originalText;

    }

}


// =========================================
// MENSAGEM DO FORMULÁRIO
// =========================================

function showProductMessage(
    text,
    type = "error"
) {

    const message =
        document.getElementById(
            "productFormMessage"
        );


    message.textContent =
        text;


    message.classList.remove(
        "hidden",
        "text-red-400",
        "text-green-400",
        "bg-red-500/10",
        "bg-green-500/10"
    );


    if (
        type === "success"
    ) {

        message.classList.add(
            "text-green-400",
            "bg-green-500/10"
        );

    }

    else {

        message.classList.add(
            "text-red-400",
            "bg-red-500/10"
        );

    }

}

// =========================================
// EDITAR PRODUTO
// =========================================

async function editProduct(
    productId
) {

    const product =
        inventoryProducts.find(
            item =>
                item.id === productId
        );


    if (!product) {

        alert(
            "Produto não encontrado."
        );

        return;

    }


    editingProductId =
        product.id;


    // ---------------------------------
    // Abrir modal
    // ---------------------------------

    const modal =
        document.getElementById(
            "productModal"
        );


    modal.classList.remove(
        "hidden"
    );


    modal.classList.add(
        "flex"
    );


    // ---------------------------------
    // Carregar lojas
    // ---------------------------------

    await loadProductStores();


    // ---------------------------------
    // Preencher campos
    // ---------------------------------

    document
        .getElementById("productName")
        .value =
        product.name || "";


    document
        .getElementById("productStore")
        .value =
        product.store_id || "";


    document
        .getElementById("productQuantity")
        .value =
        Number(
            product.quantity || 0
        );


    document
        .getElementById("productCost")
        .value =
        Number(
            product.cost_price || 0
        );


    document
        .getElementById("productMinSale")
        .value =
        Number(
            product.min_sale_price || 0
        );


    // ---------------------------------
    // Título do modal
    // ---------------------------------

    const modalTitle =
        document.querySelector(
            "#productModal h2"
        );


    if (modalTitle) {

        modalTitle.textContent =
            "Editar produto";

    }


    // ---------------------------------
    // Descrição
    // ---------------------------------

    const modalDescription =
        document.querySelector(
            "#productModal h2 + p"
        );


    if (modalDescription) {

        modalDescription.textContent =
            "Atualize as informações do produto.";

    }


    // ---------------------------------
    // Botão
    // ---------------------------------

    const saveButton =
        document.getElementById(
            "saveProductButton"
        );


    saveButton.textContent =
        "Salvar alterações";


    // ---------------------------------
    // Limpar mensagem
    // ---------------------------------

    const message =
        document.getElementById(
            "productFormMessage"
        );


    message.classList.add(
        "hidden"
    );

    message.textContent = "";

}

// =========================================
// EXCLUIR PRODUTO
// =========================================

async function deleteProduct(
    productId
) {

    const product =
        inventoryProducts.find(
            item =>
                item.id === productId
        );


    if (!product) {

        alert(
            "Produto não encontrado."
        );

        return;

    }


    const confirmed =
        confirm(
            `Tem certeza que deseja excluir o produto "${product.name}"?`
        );


    if (!confirmed) {

        return;

    }


    try {

        await Api.deleteInventoryProduct(
            productId
        );


        // Remove da lista local
        inventoryProducts =
            inventoryProducts.filter(
                item =>
                    item.id !== productId
            );


        // Atualiza a tela
        await loadInventory();


    }

    catch (error) {

        console.error(
            "Erro ao excluir produto:",
            error
        );


        alert(
            "Não foi possível excluir o produto."
        );

    }

}
