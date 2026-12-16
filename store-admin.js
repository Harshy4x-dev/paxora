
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

  function render() {
    const section = $("module-store");
    if (!section) return;

    section.innerHTML = `
      <div class="module-intro">
        <h2>PAXORA Store</h2>
        <p>Create and manage your digital product catalogue.</p>
      </div>

      <div class="admin-tools">

        <div class="admin-tools-panel">
          <h3>Add a digital product</h3>

          <p>
            New products are saved as drafts.
            Publishing does not activate checkout or downloads.
          </p>

          <div id="storeAdminMessage" class="message"></div>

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
              Private file reference (optional)
              <input
                id="spFile"
                maxlength="300"
                placeholder="Private storage reference"
              >
            </label>

            <button id="spSave" type="submit">
              Save as draft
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

  async function createProduct(event) {
    event.preventDefault();

    const title = $("spTitle").value.trim();
    const description = $("spDescription").value.trim();
    const category = $("spCategory").value;

    const priceNGN = Number($("spNGN").value);

    const priceUSD = $("spUSD").value.trim()
      ? Number($("spUSD").value)
      : null;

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
    button.textContent = "Saving...";

    try {
      await db.collection("storeProducts").add({
        title,
        description,
        category,
        priceNGN,
        priceUSD,

        fileRef: $("spFile").value.trim() || null,

        status: "draft",
        currency: "NGN",

        createdAt: timestamp(),
        updatedAt: timestamp(),

        createdBy: auth.currentUser.uid
      });

      $("storeProductForm").reset();

      showMessage(
        "Product saved as a draft. It is not available for purchase yet."
      );

      await loadProducts();

    } catch (error) {
      console.error(error);

      showMessage(
        error.message || "Could not save product. Check Firestore rules.",
        true
      );

    } finally {
      button.disabled = false;
      button.textContent = "Save as draft";
    }
  }

  async function loadProducts() {
    const rows = $("spRows");

    if (!rows) return;

    rows.innerHTML =
      '<tr><td colspan="5">Loading products...</td></tr>';

    try {
      const snapshot =
        await db.collection("storeProducts").get();

      const products = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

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
      delete: "Permanently delete this product record?",
      publish: "Mark this product as published? Checkout and secure downloads are not active yet.",
      draft: "Move this product back to draft?"
    };

    if (!confirm(question[action])) return;

    button.disabled = true;

    try {
      const productRef =
        db.collection("storeProducts").doc(id);

      if (action === "delete") {
        await productRef.delete();

        showMessage("Product record deleted.");

      } else {
        await productRef.update({
          status: action === "publish"
            ? "published"
            : "draft",

          updatedAt: timestamp(),
          updatedBy: auth.currentUser.uid
        });

        showMessage(
          action === "publish"
            ? "Product marked published in the database. Storefront connection is still required."
            : "Product moved back to draft."
        );
      }

      await loadProducts();

    } catch (error) {
      console.error(error);

      showMessage(
        error.message || "Could not update product. Check Firestore rules.",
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
