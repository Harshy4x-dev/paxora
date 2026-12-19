
(() => {
  "use strict";

  const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";
  const db = firebase.firestore();
  const auth = firebase.auth();

  const $ = id => document.getElementById(id);
  const timestamp = () => firebase.firestore.FieldValue.serverTimestamp();

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

  function message(text, error = false) {
    const box = $("academyAdminMessage");
    if (!box) return;
    box.textContent = text;
    box.className = "message show" + (error ? " error" : "");
  }

  function addStyles() {
    if ($("academyAdminStyles")) return;

    const style = document.createElement("style");
    style.id = "academyAdminStyles";
    style.textContent = `
      .academy-admin{margin-top:20px}
      .academy-panel{background:#0e1c2a;border:1px solid #ffffff18;border-radius:15px;padding:18px;margin-bottom:16px}
      .academy-panel h3{font-size:15px;margin-bottom:8px}
      .academy-panel p{font-size:12px;color:#91a2b2;line-height:1.6}
      .academy-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin-top:16px}
      .academy-form label{display:grid;gap:6px;color:#c2d0dc;font-size:12px}
      .academy-form input,.academy-form select,.academy-form textarea{width:100%;min-width:0;padding:12px;border:1px solid #ffffff22;border-radius:9px;background:#08121e;color:#fff;font:inherit;font-size:13px}
      .academy-form textarea{min-height:105px;resize:vertical}
      .academy-form .full{grid-column:1/-1}
      .academy-check{display:flex!important;align-items:center;gap:9px!important}
      .academy-check input{width:auto}
      .academy-actions{display:flex;gap:8px;flex-wrap:wrap}
      .academy-admin button{padding:10px 13px;border:1px solid #53d6c255;border-radius:9px;background:#53d6c218;color:#53d6c2;font-size:12px;font-weight:800;cursor:pointer}
      .academy-admin button:disabled{opacity:.5;cursor:not-allowed}
      .academy-admin .danger{color:#ff9999;border-color:#ff999955;background:#ff777710}
      .academy-admin .secondary{color:#d2dce5;border-color:#ffffff25;background:#ffffff0b}
      .academy-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}
      .academy-table-wrap{overflow-x:auto}
      .academy-admin table{width:100%;min-width:760px;border-collapse:collapse}
      .academy-admin th,.academy-admin td{padding:12px 10px;border-bottom:1px solid #ffffff12;text-align:left;font-size:11px;vertical-align:top}
      .academy-admin th{color:#91a2b2}
      .academy-admin td{color:#e7edf2}
      .academy-status{display:inline-block;padding:4px 8px;border-radius:20px;background:#ffffff12;font-size:10px}
      .academy-empty{padding:22px;text-align:center;color:#91a2b2;font-size:12px}
      .academy-admin .message{display:none;padding:12px;border-radius:9px;margin:12px 0;font-size:12px;background:#53d6c215;color:#a8eee3}
      .academy-admin .message.show{display:block}
      .academy-admin .message.error{background:#ff777715;color:#ffaaaa}
      @media(max-width:600px){.academy-form{grid-template-columns:1fr}.academy-form .full{grid-column:auto}.academy-panel{padding:14px}}
    `;
    document.head.appendChild(style);
  }

  function markup() {
    const section = $("module-academy");
    if (!section) return;

    section.innerHTML = `
      <div class="module-intro">
        <h2>PAXORA Academy</h2>
        <p>Create courses, manage course information and control which courses appear in the public Academy catalogue.</p>
      </div>

      <div class="academy-admin">

        <div class="academy-panel">
          <div class="academy-toolbar">
            <div>
              <h3 id="academyFormHeading">Create a course</h3>
              <p>New courses are saved as drafts until you publish them.</p>
            </div>
            <button type="button" class="secondary" id="academyReset">Clear form</button>
          </div>

          <div id="academyAdminMessage" class="message"></div>

          <form id="academyCourseForm" class="academy-form">
            <input type="hidden" id="academyCourseId">

            <label>
              Course title
              <input id="academyTitle" required maxlength="120" placeholder="e.g. Complete Web Design">
            </label>

            <label>
              Category
              <select id="academyCategory" required>
                <option value="">Choose category</option>
                <option>Web Development</option>
                <option>Graphic Design</option>
                <option>UI/UX Design</option>
                <option>Digital Marketing</option>
                <option>AI & Innovation</option>
                <option>Business & Entrepreneurship</option>
              </select>
            </label>

            <label>
              Course level
              <select id="academyLevel" required>
                <option value="">Choose level</option>
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Professional</option>
                <option>Advanced</option>
                <option>Masterclass</option>
              </select>
            </label>

            <label>
              Course price (₦)
              <input id="academyPrice" type="number" min="0" step="1" value="2000" required>
            </label>

            <label class="full">
              Short description
              <textarea id="academyShortDescription" maxlength="300" required placeholder="A short introduction shown on the course card."></textarea>
            </label>

            <label class="full">
              Full course description
              <textarea id="academyDescription" maxlength="5000" required placeholder="Explain what students will learn and what the course covers."></textarea>
            </label>

            <label class="full">
              Course cover image URL (optional)
              <input id="academyThumbnail" type="url" placeholder="https://...">
            </label>

            <label>
              Display order
              <input id="academySortOrder" type="number" min="0" step="1" value="1">
            </label>

            <label>
              Publication status
              <select id="academyStatus">
                <option value="draft">Draft — hidden from public catalogue</option>
                <option value="published">Published — visible in catalogue</option>
              </select>
            </label>

            <label class="academy-check full">
              <input type="checkbox" id="academyIsFree">
              This is a free course
            </label>

            <div class="full academy-actions">
              <button type="submit" id="academySaveButton">Save course</button>
              <button type="button" class="secondary" id="academyCancelEdit" hidden>Cancel editing</button>
            </div>
          </form>
        </div>

        <div class="academy-panel">
          <div class="academy-toolbar">
            <div>
              <h3>Course catalogue management</h3>
              <p>Review, edit, publish, unpublish or delete Academy courses.</p>
            </div>
            <div class="academy-actions">
              <button type="button" id="academyImportPack">Apply updated course pack & prices (15)</button>
              <button type="button" id="academyRefresh">Refresh courses</button>
            </div>
          </div>

          <div class="academy-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Category</th>
                  <th>Level</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="academyCourseRows">
                <tr><td colspan="6">Loading courses...</td></tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>
    `;

    $("academyCourseForm").addEventListener("submit", saveCourse);
    $("academyRefresh").addEventListener("click", loadCourses);
    $("academyReset").addEventListener("click", resetForm);
    $("academyCancelEdit").addEventListener("click", resetForm);
    $("academyCourseRows").addEventListener("click", handleCourseAction);
    $("academyImportPack").addEventListener("click", async () => {
      if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) {
        message("Administrator verification failed.", true);
        return;
      }
      if (!confirm("Apply the updated pricing and refresh all 15 Academy pack courses (including their lessons)? Existing pack courses with matching IDs will be updated.")) return;
      const button = $("academyImportPack");
      button.disabled = true;
      button.textContent = "Updating courses and prices...";
      try {
        const token = await auth.currentUser.getIdToken(true);
        const response = await fetch("/api/academy-course-pack", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
          body: JSON.stringify({})
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Course pack import failed.");
        message("Imported " + result.courses + " courses and " + result.lessons + " lessons. Refreshing catalogue...");
        await loadCourses();
      } catch (error) {
        console.error("Academy pack import error:", error);
        message(error.message || "Could not import Academy course pack.", true);
      } finally {
        button.disabled = false;
        button.textContent = "Import complete course pack (15)";
      }
    });

    $("academyIsFree").addEventListener("change", event => {
      const price = $("academyPrice");
      if (event.target.checked) {
        price.value = "0";
        price.disabled = true;
      } else {
        price.disabled = false;
        if (Number(price.value) === 0) price.value = suggestedCoursePrice($("academyLevel").value);
      }
    });

    function suggestedCoursePrice(level) {
      const prices = {
        "Beginner": 2000,
        "Intermediate": 3500,
        "Advanced": 5000,
        "Professional": 7500,
        "Masterclass": 10000
      };
      return prices[level] || 2000;
    }

    $("academyLevel").addEventListener("change", () => {
      if (!$("academyIsFree").checked && !$("academyCourseId").value) {
        $("academyPrice").value = suggestedCoursePrice($("academyLevel").value);
      }
    });

    loadCourses();
  }

  function resetForm() {
    $("academyCourseForm").reset();
    $("academyCourseId").value = "";
    $("academyPrice").disabled = false;
    $("academyPrice").value = "2000";
    $("academySortOrder").value = "1";
    $("academyStatus").value = "draft";
    $("academyFormHeading").textContent = "Create a course";
    $("academySaveButton").textContent = "Save course";
    $("academyCancelEdit").hidden = true;
    message("Form cleared.");
  }

  async function saveCourse(event) {
    event.preventDefault();

    if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) {
      message("Administrator verification failed.", true);
      return;
    }

    const id = $("academyCourseId").value;
    const title = $("academyTitle").value.trim();
    const category = $("academyCategory").value;
    const level = $("academyLevel").value;
    const shortDescription = $("academyShortDescription").value.trim();
    const description = $("academyDescription").value.trim();
    const thumbnailUrl = $("academyThumbnail").value.trim();
    const isFree = $("academyIsFree").checked;
    const price = isFree ? 0 : Number($("academyPrice").value);
    const sortOrder = Number($("academySortOrder").value);
    const status = $("academyStatus").value;
    const button = $("academySaveButton");

    if (!title || !category || !level || !shortDescription || !description) {
      message("Please complete all required course information.", true);
      return;
    }

    if (!Number.isFinite(price) || price < 0 || (!isFree && price <= 0)) {
      message("Enter a valid course price. Paid courses must have a price above zero.", true);
      return;
    }

    if (thumbnailUrl && !/^https:\/\//i.test(thumbnailUrl)) {
      message("The course image must use a secure HTTPS link.", true);
      return;
    }

    if (!Number.isFinite(sortOrder) || sortOrder < 0) {
      message("Enter a valid display order.", true);
      return;
    }

    const courseData = {
      title,
      category,
      level,
      shortDescription,
      description,
      thumbnailUrl,
      isFree,
      price,
      sortOrder,
      status,
      updatedAt: timestamp(),
      updatedBy: auth.currentUser.uid
    };

    button.disabled = true;
    button.textContent = "Saving...";

    try {
      if (id) {
        await db.collection("academyCourses").doc(id).update(courseData);
        message("Course updated successfully.");
      } else {
        courseData.createdAt = timestamp();
        courseData.createdBy = auth.currentUser.uid;
        await db.collection("academyCourses").add(courseData);
        message("Course created successfully.");
      }

      resetForm();
      await loadCourses();

    } catch (error) {
      console.error("Academy save error:", error);
      message(error.message || "Could not save this course.", true);
    } finally {
      button.disabled = false;
      button.textContent = $("academyCourseId").value ? "Update course" : "Save course";
    }
  }

  async function loadCourses() {
    const rows = $("academyCourseRows");
    if (!rows) return;

    rows.innerHTML = `<tr><td colspan="6">Loading courses...</td></tr>`;

    try {
      const snapshot = await db.collection("academyCourses").get();
      const courses = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      courses.sort((a, b) =>
        (Number(a.sortOrder) || 999) - (Number(b.sortOrder) || 999)
      );

      if (!courses.length) {
        rows.innerHTML = `<tr><td colspan="6" class="academy-empty">No Academy courses have been created yet.</td></tr>`;
        return;
      }

      rows.innerHTML = courses.map(course => {
        const status = course.status || "draft";
        const toggleStatus = status === "published" ? "draft" : "published";
        const toggleLabel = status === "published" ? "Unpublish" : "Publish";
        const price = course.isFree || Number(course.price) === 0
          ? "Free"
          : "₦" + (Number(course.price) || 0).toLocaleString("en-NG");

        return `
          <tr>
            <td>
              <strong>${escapeHTML(course.title || "Untitled course")}</strong>
              <br><span style="color:#91a2b2">${escapeHTML(course.id)}</span>
            </td>
            <td>${escapeHTML(course.category || "—")}</td>
            <td>${escapeHTML(course.level || "—")}</td>
            <td>${price}</td>
            <td><span class="academy-status">${escapeHTML(status)}</span></td>
            <td>
              <div class="academy-actions">
                <button data-academy-action="edit" data-id="${escapeHTML(course.id)}">Edit</button>
                <button data-academy-action="${toggleStatus}" data-id="${escapeHTML(course.id)}">${toggleLabel}</button>
                <button class="danger" data-academy-action="delete" data-id="${escapeHTML(course.id)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      }).join("");

    } catch (error) {
      console.error("Academy load error:", error);
      rows.innerHTML = `<tr><td colspan="6" class="academy-empty">Unable to load courses. Check your Firestore permissions.</td></tr>`;
      message(error.message || "Could not load Academy courses.", true);
    }
  }

  async function handleCourseAction(event) {
    const button = event.target.closest("[data-academy-action]");
    if (!button) return;

    if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) {
      message("Administrator verification failed.", true);
      return;
    }

    const id = button.dataset.id;
    const action = button.dataset.academyAction;

    if (!id || !["edit", "published", "draft", "delete"].includes(action)) return;

    button.disabled = true;

    try {
      const ref = db.collection("academyCourses").doc(id);
      const snapshot = await ref.get();

      if (!snapshot.exists) throw new Error("This course no longer exists.");

      const course = snapshot.data();

      if (action === "edit") {
        $("academyCourseId").value = id;
        $("academyTitle").value = course.title || "";
        $("academyCategory").value = course.category || "";
        $("academyLevel").value = course.level || "";
        $("academyShortDescription").value = course.shortDescription || "";
        $("academyDescription").value = course.description || "";
        $("academyThumbnail").value = course.thumbnailUrl || "";
        $("academyIsFree").checked = Boolean(course.isFree) || Number(course.price) === 0;
        $("academyPrice").disabled = $("academyIsFree").checked;
        $("academyPrice").value = $("academyIsFree").checked ? "0" : (course.price ?? 2000);
        $("academySortOrder").value = course.sortOrder ?? 1;
        $("academyStatus").value = course.status || "draft";
        $("academyFormHeading").textContent = "Edit course";
        $("academySaveButton").textContent = "Update course";
        $("academyCancelEdit").hidden = false;
        $("academyTitle").scrollIntoView({ behavior: "smooth", block: "center" });
        message("Course loaded. Make your changes and select Update course.");
        return;
      }

      if (action === "delete") {
        if (!confirm("Permanently delete this course record? This does not delete separate lesson records or student records.")) return;
        await ref.delete();
        message("Course record deleted.");
      } else {
        if (!confirm(`Are you sure you want to ${action === "published" ? "publish" : "unpublish"} this course?`)) return;
        await ref.update({
          status: action,
          updatedAt: timestamp(),
          updatedBy: auth.currentUser.uid
        });
        message(action === "published" ? "Course published." : "Course unpublished.");
      }

      await loadCourses();

    } catch (error) {
      console.error("Academy action error:", error);
      message(error.message || "Could not complete this action.", true);
    } finally {
      button.disabled = false;
    }
  }

  function initialize() {
    if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) return;
    addStyles();
    markup();
  }

  auth.onAuthStateChanged(user => {
    if (user && user.uid === ADMIN_UID) initialize();
  });
})();
