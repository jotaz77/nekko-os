let context=null;
let order=null;

document.addEventListener("DOMContentLoaded",init);
window.addEventListener("beforeprint", updatePrintDate);

async function init(){
    try{
        const result=await Bootstrap.init();
        context=result.context;

        const id=new URLSearchParams(window.location.search).get("id");
        if(!id){showError("Ordem de serviço não encontrada.");return;}

        order=await Api.getServiceOrder(id);
        if(!order){showError("Ordem de serviço não encontrada.");return;}

        if(!["pronta","entregue"].includes(String(order.status||"").trim().toLowerCase())){
            showError("O termo de garantia só pode ser emitido para uma OS com status Pronta ou Entregue.");
            return;
        }

        order.service_order_items=await Api.getServiceOrderItems(id);

        preencherGarantia();

        setTimeout(()=>window.print(),300);

    }catch(error){
        console.error(error);
        showError("Não foi possível carregar o termo de garantia.");
    }
}

function preencherGarantia(){
    const company=context?.company||{};
    const store=context?.store||{};

    // Cabeçalho: exibe somente a unidade e seus dados de contato.
    setText("storeName",store.name||"UNIDADE");
    setText("storeAddress",buildStoreAddress(store));
    setText("storePhone",store.phone?`Contato: ${formatPhone(store.phone)}`:"Contato não informado");

    setText("osNumber",order.os_number);

    setText("customerName",order.customer_name);
    setText("customerPhone",formatPhone(order.customer_phone));

    const address=[order.customer_address,order.customer_number].filter(Boolean).join(", ");
    setText("customerAddress",address||"Não informado");

    setText("deviceType",order.device_type);
    setText("deviceBrand",order.brand);
    setText("deviceModel",order.model);

    renderDeviceLock();

    setText("reportedProblem",order.reported_issue||order.problem||"-");
    setText("observations",order.notes||"-");

    const items=getServiceItems();
    renderServiceItems(items);
    const warrantyOverrideDays=getWarrantyOverrideDays();
    renderWarrantyTerms(items,warrantyOverrideDays);

    updatePrintDate();
}

function updatePrintDate(){
    if(!order)return;
    const printedAt = new Date();
    const delivered = order.status === "Entregue";
    const delivery = delivered ? (order.delivered_at || order.delivery_date) : null;
    setText("warrantyDateLabel", delivered ? "Entrega" : "Emissão");
    setText("warrantyDate", delivered ? formatDateTime(delivery) : formatDateTime(printedAt));
    setText("printedAt",formatDateTime(printedAt));
}

function getServiceItems(){
    const items=Array.isArray(order.service_order_items)?order.service_order_items:[];
    if(items.length){
        return items.map(item=>({
            name:item.service_name||item.service||item.name||"Serviço",
            price:Number(item.unit_price??item.price??0)
        }));
    }
    if(order.service){
        return [{name:order.service,price:Number(order.price??0)}];
    }
    return [];
}

function renderServiceItems(items){
    const container=document.getElementById("serviceItemsList");
    const totalElement=document.getElementById("serviceTotal");
    if(!container)return;

    if(!items.length){
        container.innerHTML="<p>Nenhum serviço informado.</p>";
        if(totalElement)totalElement.textContent=formatMoney(0);
        return;
    }

    let total=0;
    container.innerHTML=items.map(item=>{
        const price=Number(item.price||0);
        total+=price;
        return `<div class="row"><span>${escapeHtml(item.name)}</span><span>${formatMoney(price)}</span></div>`;
    }).join("");

    if(totalElement)totalElement.textContent=formatMoney(total);
}

const WARRANTY_RULES={
    screen:{
        title:"TROCA DE TELA / TROCA DA FRONTAL — 90 DIAS DE GARANTIA, COM TANTO QUE O DEFEITO NÃO SEJA CAUSADO POR MAU USO!",
        paragraphs:["Não cobrimos a garantia caso o defeito tenha sido causado por mau uso, incluindo rachaduras, LCD manchado, manchas, oxidação, marcas de água, gotículas ou gotas de água."]
    },
    premiumBattery:{
        title:"BATERIA PREMIUM — 1 ANO DE GARANTIA, COM TANTO QUE O DEFEITO NÃO SEJA CAUSADO POR MAU USO",
        paragraphs:["Não garatimos problemas causados por mau uso, incluindo, bateria viciada, inxada, oxidada, entre outros!"]
    },
    parallelBattery:{
        title:"BATERIA PARALELA — 90 DIAS DE GARANTIA",
        paragraphs:["Não garatimos problemas causados por mau uso, incluindo, bateria viciada, inxada, oxidada, entre outros!"]
    },
    board:{
        title:"REPARO / REPARO DE PLACA / MEMÓRIA / CPU — 90 DIAS DE GARANTIA",
        paragraphs:["Não garantimos problemas futuros causados por mau uso."]
    },
    component:{
        title:"TROCA DE COMPONENTE — 90 DIAS DE GARANTIA",
        paragraphs:["Não garantimos problemas futuros causados por mau uso."]
    }
};

function renderWarrantyTerms(items, overrideDays = null){
    const container=document.getElementById("warrantyTerms");
    if(!container)return;

    const rules=[];
    items.forEach(item=>{
        const key=classifyWarranty(item.name);
        if(key&&!rules.includes(key))rules.push(key);
    });

    if(!rules.length){
        const prazo=overrideDays===30?"1 MÊS":overrideDays===60?"2 MESES":"90 DIAS";
        container.innerHTML=`<div class="warranty-item"><div class="warranty-title">GARANTIA — ${prazo}</div></div>`;
        return;
    }

    container.innerHTML=rules.map(key=>{
        const rule=WARRANTY_RULES[key];
        let title=rule.title;
        if (overrideDays !== null && key !== "board") {
            const prazo = overrideDays === 30 ? "1 MÊS" : overrideDays === 60 ? "2 MESES" : `${overrideDays} DIAS`;
            title = replaceWarrantyDuration(title, prazo);
        }
        return `<div class="warranty-item">
            <div class="warranty-title">${escapeHtml(title)}</div>
            ${rule.paragraphs.map(p=>`<p>${escapeHtml(p)}</p>`).join("")}
        </div>`;
    }).join("");
}


function getWarrantyOverrideDays(){
    const value=Number(new URLSearchParams(window.location.search).get("warranty_days"));
    return value===30||value===60 ? value : null;
}

function replaceWarrantyDuration(title, prazo){
    return String(title)
        .replace(/90 DIAS DE GARANTIA/gi, `${prazo} DE GARANTIA`)
        .replace(/1 ANO DE GARANTIA/gi, `${prazo} DE GARANTIA`);
}

function classifyWarranty(serviceName){
    const text=normalizeText(serviceName);

    const hasBattery=text.includes("bateria");
    const hasPremium=text.includes("premium");
    const hasParallel=text.includes("paralela")||text.includes("paralelo");
    const hasScreen=text.includes("tela")||text.includes("display")||text.includes("lcd");
    const hasReplacement=text.includes("troca")||text.includes("substituicao")||text.includes("substituir");
    const hasBoard=text.includes("placa")||text.includes("memoria")||text.includes("cpu");
    const hasBoardRepair=text.includes("reparo")||text.includes("conserto")||text.includes("manutencao");

    if(hasBattery&&hasPremium)return"premiumBattery";
    if(hasBattery&&hasParallel)return"parallelBattery";
    if(hasScreen&&hasReplacement)return"screen";
    if(hasBoard&&hasBoardRepair)return"board";
    if(hasReplacement)return"component";

    return null;
}

function renderDeviceLock(){
    const container=document.getElementById("deviceLockContainer");
    if(!container)return;

    if(!order.lock_type||order.lock_type==="none"){
        container.innerHTML=`<p class="no-lock">SEM SENHA</p>`;
        return;
    }

    const typeMap={pin:"PIN",password:"Senha",pattern:"Padrão",biometric:"Biometria",face:"Face ID"};
    const type=typeMap[order.lock_type]||order.lock_type;
    let value="-";

    switch(order.lock_type){
        case"pin":value=order.lock_pin||"-";break;
        case"password":value=order.lock_password||"-";break;
        case"pattern":value=order.lock_pattern||"-";break;
    }

    container.innerHTML=`<p class="lock-title">Bloqueio: ${escapeHtml(type)}</p><p class="lock-value">${escapeHtml(String(value))}</p>`;
}

function buildStoreAddress(store){
    const streetLine=[store.street,store.number].filter(Boolean).join(", ");
    const locationLine=[store.neighborhood,[store.city,store.state].filter(Boolean).join("/")].filter(Boolean).join(" • ");
    const addressParts=[streetLine,locationLine];
    if(store.zip_code)addressParts.push(`CEP: ${store.zip_code}`);
    if(store.complement)addressParts.push(`Compl.: ${store.complement}`);
    return addressParts.filter(Boolean).join(" • ")||"Endereço não informado";
}

function normalizeText(value){
    return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
}

function escapeHtml(value){
    return String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");
}

function setText(id,value){
    const element=document.getElementById(id);
    if(element)element.textContent=value||"-";
}

function formatMoney(value){
    return Number(value||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
}

function formatDateTime(value){
    if(!value)return"-";
    if(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split("-").reverse().join("/");
    return new Date(value).toLocaleString("pt-BR", {timeZone:"America/Sao_Paulo"});
}

function formatPhone(value){
    return value?String(value):"-";
}

function showError(message){
    document.body.innerHTML=`<div class="error-screen"><strong>NEKKO OS</strong><p>${escapeHtml(message)}</p></div>`;
}
