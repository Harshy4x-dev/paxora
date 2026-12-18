(() => {
  "use strict";

  const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";

  const auth = firebase.auth();
  const db = firebase.firestore();
  const $ = id => document.getElementById(id);

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[c]);

  const timestamp = () =>
    firebase.firestore.FieldValue.serverTimestamp();

  function showMessage(text, error = false) {
    const el = $("storeAdminMessage");
    if (!el) return;

    el.textContent = text;
    el.className = "message show" + (error ? " error" : "");
  }

  async function apiRequest(method, body) {
    const user = auth.currentUser;
    if (!user || user.uid !== ADMIN_UID) {
      throw new Error("Master Admin authentication is required.");
    }
    const token = await user.getIdToken();
    const response = await fetch("/api/store-products", {
      method,
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store"
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Store request failed.");
    return result;
  }

  function render() {
    const section = $("module-store");
    if (!section) return;

    section.innerHTML = `
      <div class="module-intro">
        <h2>PAXORA Store</h2>
        <p>
          Create and manage digital products.
          Files upload to your existing private Vercel Blob store.
        </p>
      </div>

      <div class="admin-tools">

        <div class="admin-tools-panel">
          <h3>Add a digital product</h3>

          <p>
            Products save as drafts.
            Uploading a file does not activate checkout or downloads.
          </p>

          <div id="storeAdminMessage" class="message" role="status"></div>

          <form id="storeProductForm" class="admin-tools-form">

            <label>
              Product name
              <input
                id="spTitle"
                required
                maxlength="100"
                placeholder="Business Starter Blueprint"
              >
            </label>

            <label>
              Description
              <input
                id="spDescription"
                required
                maxlength="260"
                placeholder="What does the customer receive?"
              >
            </label>

            <label>
              Category
              <select id="spCategory">
                <option>Business Resources</option>
                <option>Marketing Resources</option>
                <option>Productivity Tools</option>
                <option>Design Resources</option>
              </select>
            </label>

            <label>
              Price in naira (₦)
              <input
                id="spNGN"
                type="number"
                min="0"
                step="1"
                required
                placeholder="2500"
              >
            </label>

            <label>
              Price in US dollars (optional)
              <input
                id="spUSD"
                type="number"
                min="0"
                step="0.01"
                placeholder="3.99"
              >
            </label>

            <label>
              Digital product file
              <input
                id="spFile"
                type="file"
                accept=".pdf,.zip,.txt,.png,.jpg,.jpeg,.docx,.pptx,.xlsx"
                required
              >
            </label>

            <p id="spUploadProgress" class="muted" aria-live="polite"></p>

            <button id="spSave" type="submit">
              Upload file & save draft
            </button>

          </form>
        </div>

        <div class="admin-tools-panel">

          <div class="toolbar">
            <div>
              <h3>Product catalogue</h3>
              <p>Review prices and publishing status.</p>
            </div>

            <button id="spRefresh" type="button">
              Refresh
            </button>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody id="spRows">
                <tr>
                  <td colspan="5">Loading...</td>
                </tr>
              </tbody>
            </table>
          </div>

        </div>
      </div>
    `;

    $("storeProductForm").addEventListener(
      "submit",
      createProduct
    );

    $("spRefresh").addEventListener(
      "click",
      loadProducts
    );

    $("spRows").addEventListener(
      "click",
      productAction
    );

    loadProducts();
  }

  async function uploadPrivateFile(file) {
    if (!file) {
      throw new Error("Choose a digital product file first.");
    }

    const user = auth.currentUser;

    if (!user || user.uid !== ADMIN_UID) {
      throw new Error(
        "Master Admin authentication is required to upload."
      );
    }

    const allowedTypes = new Set([
      "application/pdf",
      "application/zip",
      "text/plain",
      "image/png",
      "image/jpeg",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    ]);

    if (!allowedTypes.has(file.type)) {
      throw new Error(
        "Unsupported file type. Choose PDF, ZIP, TXT, PNG, JPG, DOCX, PPTX or XLSX."
      );
    }

    const blobClient = await import(
      "https://esm.sh/@vercel/blob@2.3.1/client"
    );

    const firebaseIdToken = await user.getIdToken(true);

    const safeName = file.name.replace(
      /[^a-zA-Z0-9._-]/g,
      "_"
    );

    const pathname =
      `paxora-store/${user.uid}/${Date.now()}-${safeName}`;

    const result = await blobClient.upload(
      pathname,
      file,
      {
        access: "private",

        handleUploadUrl: "/api/store-upload",

        clientPayload: JSON.stringify({
          firebaseIdToken
        }),

        onUploadProgress: progress => {
          const progressEl = $("spUploadProgress");

          if (progressEl) {
            progressEl.textContent =
              `Uploading file: ${Math.round(
                progress.percentage || 0
              )}%`;
          }
        }
      }
    );

    return {
      blobUrl: result.url,
      pathname: result.pathname,
      contentType: file.type,
      fileName: file.name,
      size: file.size
    };
  }

  async function createProduct(event) {
    event.preventDefault();

    const title = $("spTitle").value.trim();
    const description = $("spDescription").value.trim();
    const category = $("spCategory").value;

    const priceNGN = Number($("spNGN").value);

    const priceUSD = $("spUSD").value.trim()
      ? Number($("spUSD").value)
      : null;

    const file = $("spFile").files[0];

    if (
      !title ||
      !description ||
      !Number.isFinite(priceNGN) ||
      priceNGN < 0 ||
      (
        priceUSD !== null &&
        (!Number.isFinite(priceUSD) || priceUSD < 0)
      )
    ) {
      showMessage(
        "Please check the product details and prices.",
        true
      );

      return;
    }

    const button = $("spSave");

    button.disabled = true;
    button.textContent = "Uploading & saving...";

    $("spUploadProgress").textContent =
      "Preparing secure upload...";

    try {
      const uploadedFile = await uploadPrivateFile(file);

      await apiRequest("POST", {
        title,
        description,
        category,
        priceNGN,
        priceUSD,
        fileRef: uploadedFile.pathname
      });

      $("storeProductForm").reset();

      $("spUploadProgress").textContent = "";

      showMessage(
        "File uploaded to private Blob storage and product saved as a draft. Checkout and customer downloads are not enabled yet."
      );

      await loadProducts();

    } catch (error) {
      console.error(error);

      showMessage(
        error.message ||
        "Could not upload or save product. Check the upload endpoint and Firestore rules.",
        true
      );

    } finally {
      button.disabled = false;
      button.textContent = "Upload file & save draft";
    }
  }

  async function loadProducts() {
    const rows = $("spRows");

    if (!rows) return;

    rows.innerHTML =
      '<tr><td colspan="5">Loading products...</td></tr>';

    try {
      const result = await apiRequest("GET");
      const products = Array.isArray(result.products) ? result.products : [];

      products.sort((a, b) =>
        (b.createdAt?.toMillis?.() || 0) -
        (a.createdAt?.toMillis?.() || 0)
      );

      if (!products.length) {
        rows.innerHTML = `
          <tr>
            <td colspan="5">
              No products yet. Add your first product above.
            </td>
          </tr>
        `;

        return;
      }

      rows.innerHTML = products.map(product => `
        <tr>

          <td>
            <strong>${esc(product.title)}</strong>
            <br>
            <span class="muted">
              ${esc(product.description)}
            </span>
          </td>

          <td>${esc(product.category)}</td>

          <td>
            ₦${Number(product.priceNGN || 0).toLocaleString("en-NG")}

            ${
              product.priceUSD != null
                ? `<br><span class="muted">
                    $${Number(product.priceUSD).toFixed(2)}
                   </span>`
                : ""
            }
          </td>

          <td>
            <span class="status-pill">
              ${esc(product.status || "draft")}
            </span>
          </td>

          <td>
            <div class="actions">

              <button
                data-action="publish"
                data-id="${esc(product.id)}"
                ${product.status === "published" ? "disabled" : ""}
              >
                Publish
              </button>

              <button
                data-action="draft"
                data-id="${esc(product.id)}"
                ${product.status === "draft" ? "disabled" : ""}
              >
                Unpublish
              </button>

              <button
                class="danger"
                data-action="delete"
                data-id="${esc(product.id)}"
              >
                Delete
              </button>

            </div>
          </td>

        </tr>
      `).join("");

    } catch (error) {
      console.error(error);

      rows.innerHTML = `
        <tr>
          <td colspan="5">
            Could not load products. Check Firestore rules.
          </td>
        </tr>
      `;

      showMessage(
        error.message || "Could not load products.",
        true
      );
    }
  }

  async function productAction(event) {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (
      !id ||
      !["publish", "draft", "delete"].includes(action)
    ) {
      return;
    }

    const question = {
      delete:
        "Permanently delete this product record and attempt to remove its private Blob file? If Blob deletion fails, the file may remain.",

      publish:
        "Publish this product in the public Store catalogue? Checkout requires a linked private product file.",

      draft:
        "Move this product back to draft?"
    };

    if (!confirm(question[action])) return;

    button.disabled = true;

    try {
      if (action === "delete") {
        await apiRequest("DELETE", { id });
        showMessage("Product record and associated private file reference deleted.");
      } else {
        await apiRequest("PATCH", {
          id,
          status: action === "publish" ? "published" : "draft"
        });
        showMessage(
          action === "publish"
            ? "Product published to the Store catalogue."
            : "Product moved back to draft."
        );
      }

      await loadProducts();

    } catch (error) {
      console.error(error);

      showMessage(
        error.message ||
        "Could not update product. Check Firestore rules.",
        true
      );

      button.disabled = false;
    }
  }

  auth.onAuthStateChanged(user => {
    if (user && user.uid === ADMIN_UID) {
      render();
    }
  });

})();
