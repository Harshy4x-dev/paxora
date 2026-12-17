
(() => {
  "use strict";

  const ADMIN_UID = "ZhH0ahUDdgTppa7l1aimdDO89nx1";
  const db = firebase.firestore();
  const auth = firebase.auth();

  const $ = id => document.getElementById(id);
  const stamp = () => firebase.firestore.FieldValue.serverTimestamp();

  const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[char]);

  let selectedCourseId = "";

  function addStyles() {
    if ($("academyLessonsStyles")) return;

    const style = document.createElement("style");
    style.id = "academyLessonsStyles";
    style.textContent = `
      .lesson-admin{margin-top:20px}
      .lesson-panel{background:#0e1c2a;border:1px solid #ffffff18;border-radius:15px;padding:18px;margin-bottom:16px}
      .lesson-panel h3{font-size:15px;margin-bottom:8px}
      .lesson-panel p{font-size:12px;color:#91a2b2;line-height:1.6}
      .lesson-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:15px}
      .lesson-form label{display:grid;gap:6px;color:#c2d0dc;font-size:12px}
      .lesson-form input,.lesson-form select,.lesson-form textarea{width:100%;min-width:0;padding:12px;border:1px solid #ffffff22;border-radius:9px;background:#08121e;color:white;font:inherit;font-size:13px}
      .lesson-form textarea{min-height:100px;resize:vertical}
      .lesson-form .full{grid-column:1/-1}
      .lesson-form .check{display:flex;align-items:center;gap:9px}
      .lesson-form .check input{width:auto}
      .lesson-actions{display:flex;gap:7px;flex-wrap:wrap}
      .lesson-admin button{padding:9px 12px;border:1px solid #53d6c255;border-radius:9px;background:#53d6c218;color:#53d6c2;font-size:11px;font-weight:800;cursor:pointer}
      .lesson-admin button:disabled{opacity:.5;cursor:not-allowed}
      .lesson-admin button.danger{color:#ff9999;border-color:#ff999955;background:#ff777710}
      .lesson-admin button.secondary{color:#d2dce5;border-color:#ffffff25;background:#ffffff0b}
      .lesson-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}
      .lesson-table-wrap{overflow-x:auto}
      .lesson-admin table{width:100%;min-width:720px;border-collapse:collapse}
      .lesson-admin th,.lesson-admin td{padding:11px 9px;border-bottom:1px solid #ffffff12;text-align:left;font-size:11px;vertical-align:top}
      .lesson-admin th{color:#91a2b2}
      .lesson-admin td{color:#e7edf2}
      .lesson-pill{display:inline-block;padding:4px 8px;border-radius:20px;background:#ffffff12;font-size:10px}
      .lesson-message{display:none;padding:11px;border-radius:9px;margin:12px 0;font-size:12px;background:#53d6c215;color:#a8eee3}
      .lesson-message.show{display:block}
      .lesson-message.error{background:#ff777715;color:#ffaaaa}
      @media(max-width:600px){.lesson-panel{padding:14px}.lesson-form{grid-template-columns:1fr}.lesson-form .full{grid-column:auto}}
    `;
    document.head.appendChild(style);
  }

  function installPanel() {
    if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) return;

    const section = $("module-academy");
    if (!section || !$("academyCourseForm") || $("academyLessonsManager")) return;

    addStyles();

    const panel = document.createElement("div");
    panel.id = "academyLessonsManager";
    panel.className = "lesson-admin";

    panel.innerHTML = `
      <div class="lesson-panel">
        <div class="lesson-toolbar">
          <div>
            <h3>Academy Lesson Manager</h3>
            <p>Create and organise lessons inside your courses.</p>
          </div>
          <button type="button" class="secondary" id="lessonRefreshCourses">Refresh courses</button>
        </div>

        <div id="lessonMessage" class="lesson-message"></div>

        <label style="display:grid;gap:7px;font-size:12px;color:#c2d0dc">
          Select a course
          <select id="lessonCourseSelect" style="width:100%;padding:12px;border:1px solid #ffffff22;border-radius:9px;background:#08121e;color:white">
            <option value="">Loading courses...</option>
          </select>
        </label>
      </div>

      <div class="lesson-panel">
        <div class="lesson-toolbar">
          <div>
            <h3 id="lessonFormHeading">Create a lesson</h3>
            <p>Lessons are saved as drafts by default.</p>
          </div>
          <button type="button" class="secondary" id="lessonClear">Clear form</button>
        </div>

        <form id="lessonForm" class="lesson-form">
          <input type="hidden" id="lessonId">

          <label class="full">
            Lesson title
            <input id="lessonTitle" required maxlength="150" placeholder="e.g. Introduction to HTML">
          </label>

          <label>
            Lesson type
            <select id="lessonType">
              <option value="video">Video lesson</option>
              <option value="text">Text lesson</option>
            </select>
          </label>

          <label>
            Duration (minutes)
            <input id="lessonDuration" type="number" min="0" step="1" value="10">
          </label>

          <label class="full">
            Video URL (HTTPS)
            <input id="lessonVideoUrl" type="url" placeholder="https://...">
          </label>

          <label class="full">
            Lesson content / notes
            <textarea id="lessonContent" maxlength="15000" placeholder="Write lesson notes, instructions or learning content here..."></textarea>
          </label>

          <label class="full">
            Learning resource URL (optional)
            <input id="lessonResourceUrl" type="url" placeholder="https://...">
          </label>

          <label>
            Display order
            <input id="lessonSortOrder" type="number" min="0" step="1" value="1">
          </label>

          <label>
            Publication status
            <select id="lessonStatus">
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </label>

          <label class="check full">
            <input id="lessonFreePreview" type="checkbox">
            Make this lesson available as a free preview
          </label>

          <div class="full lesson-actions">
            <button type="submit" id="lessonSaveButton">Save lesson</button>
            <button type="button" class="secondary" id="lessonCancelEdit" hidden>Cancel editing</button>
          </div>
        </form>
      </div>

      <div class="lesson-panel">
        <div class="lesson-toolbar">
          <div>
            <h3>Course lessons</h3>
            <p>Manage the lessons belonging to the selected course.</p>
          </div>
          <button type="button" id="lessonRefreshList">Refresh lessons</button>
        </div>

        <div class="lesson-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Lesson</th>
                <th>Type</th>
                <th>Duration</th>
                <th>Status</th>
                <th>Preview</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="lessonRows">
              <tr><td colspan="7">Select a course to view its lessons.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    section.appendChild(panel);

    $("lessonCourseSelect").addEventListener("change", event => {
      selectedCourseId = event.target.value;
      resetForm(false);
      loadLessons();
    });

    $("lessonForm").addEventListener("submit", saveLesson);
    $("lessonClear").addEventListener("click", () => resetForm(true));
    $("lessonCancelEdit").addEventListener("click", () => resetForm(true));
    $("lessonRefreshCourses").addEventListener("click", loadCourses);
    $("lessonRefreshList").addEventListener("click", loadLessons);
    $("lessonRows").addEventListener("click", handleLessonAction);

    loadCourses();
  }

  function showMessage(text, error = false) {
    const box = $("lessonMessage");
    if (!box) return;
    box.textContent = text;
    box.className = "lesson-message show" + (error ? " error" : "");
  }

  async function loadCourses() {
    const select = $("lessonCourseSelect");
    if (!select) return;

    select.innerHTML = `<option value="">Loading courses...</option>`;

    try {
      const snapshot = await db.collection("academyCourses").get();
      const courses = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      courses.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));

      if (!courses.length) {
        select.innerHTML = `<option value="">No courses found</option>`;
        selectedCourseId = "";
        return;
      }

      select.innerHTML =
        `<option value="">Choose a course</option>` +
        courses.map(course => `
          <option value="${escapeHTML(course.id)}">
            ${escapeHTML(course.title || "Untitled course")} (${escapeHTML(course.status || "draft")})
          </option>
        `).join("");

      if (selectedCourseId && courses.some(course => course.id === selectedCourseId)) {
        select.value = selectedCourseId;
      } else {
        selectedCourseId = "";
      }

      showMessage(`${courses.length} course(s) available. Select one to manage its lessons.`);
      loadLessons();

    } catch (error) {
      console.error(error);
      select.innerHTML = `<option value="">Could not load courses</option>`;
      showMessage(error.message || "Unable to load courses.", true);
    }
  }

  function resetForm(showNotice = true) {
    const form = $("lessonForm");
    if (!form) return;

    form.reset();
    $("lessonId").value = "";
    $("lessonDuration").value = "10";
    $("lessonSortOrder").value = "1";
    $("lessonStatus").value = "draft";
    $("lessonFormHeading").textContent = "Create a lesson";
    $("lessonSaveButton").textContent = "Save lesson";
    $("lessonCancelEdit").hidden = true;

    if (showNotice) showMessage("Lesson form cleared.");
  }

  function validHttps(value) {
    if (!value) return true;
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  }

  async function saveLesson(event) {
    event.preventDefault();

    if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) {
      showMessage("Administrator verification failed.", true);
      return;
    }

    if (!selectedCourseId) {
      showMessage("Select a course before saving a lesson.", true);
      return;
    }

    const title = $("lessonTitle").value.trim();
    const type = $("lessonType").value;
    const videoUrl = $("lessonVideoUrl").value.trim();
    const content = $("lessonContent").value.trim();
    const resourceUrl = $("lessonResourceUrl").value.trim();
    const durationMinutes = Number($("lessonDuration").value);
    const sortOrder = Number($("lessonSortOrder").value);
    const status = $("lessonStatus").value;
    const isFreePreview = $("lessonFreePreview").checked;
    const id = $("lessonId").value;

    if (!title) {
      showMessage("Enter a lesson title.", true);
      return;
    }

    if (!Number.isFinite(durationMinutes) || durationMinutes < 0 ||
        !Number.isFinite(sortOrder) || sortOrder < 0) {
      showMessage("Enter valid duration and display order values.", true);
      return;
    }

    if (type === "video" && !videoUrl) {
      showMessage("Add a video URL for this video lesson.", true);
      return;
    }

    if (videoUrl && !validHttps(videoUrl)) {
      showMessage("The video URL must use HTTPS.", true);
      return;
    }

    if (resourceUrl && !validHttps(resourceUrl)) {
      showMessage("The learning resource URL must use HTTPS.", true);
      return;
    }

    const button = $("lessonSaveButton");
    button.disabled = true;
    button.textContent = "Saving...";

    const lessonData = {
      title,
      type,
      videoUrl,
      content,
      resourceUrl,
      durationMinutes,
      sortOrder,
      status,
      isFreePreview,
      updatedAt: stamp(),
      updatedBy: auth.currentUser.uid
    };

    try {
      const lessons = db.collection("academyCourses")
        .doc(selectedCourseId)
        .collection("lessons");

      if (id) {
        await lessons.doc(id).update(lessonData);
        showMessage("Lesson updated successfully.");
      } else {
        lessonData.createdAt = stamp();
        lessonData.createdBy = auth.currentUser.uid;
        await lessons.add(lessonData);
        showMessage("Lesson created successfully.");
      }

      resetForm(false);
      await loadLessons();

    } catch (error) {
      console.error("Lesson save error:", error);
      showMessage(error.message || "Could not save this lesson.", true);
    } finally {
      button.disabled = false;
      button.textContent = $("lessonId").value ? "Update lesson" : "Save lesson";
    }
  }

  async function loadLessons() {
    const rows = $("lessonRows");
    if (!rows) return;

    if (!selectedCourseId) {
      rows.innerHTML = `<tr><td colspan="7">Select a course to view its lessons.</td></tr>`;
      return;
    }

    rows.innerHTML = `<tr><td colspan="7">Loading lessons...</td></tr>`;

    try {
      const snapshot = await db.collection("academyCourses")
        .doc(selectedCourseId)
        .collection("lessons")
        .get();

      const lessons = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));

      lessons.sort((a, b) =>
        (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0)
      );

      if (!lessons.length) {
        rows.innerHTML = `<tr><td colspan="7">No lessons have been added to this course yet.</td></tr>`;
        return;
      }

      rows.innerHTML = lessons.map(lesson => `
        <tr>
          <td>${Number(lesson.sortOrder) || 0}</td>
          <td><strong>${escapeHTML(lesson.title || "Untitled lesson")}</strong><br>
            <span style="color:#91a2b2">${escapeHTML(lesson.id)}</span>
          </td>
          <td>${escapeHTML(lesson.type || "text")}</td>
          <td>${Number(lesson.durationMinutes) || 0} min</td>
          <td><span class="lesson-pill">${escapeHTML(lesson.status || "draft")}</span></td>
          <td>${lesson.isFreePreview ? "Yes" : "No"}</td>
          <td>
            <div class="lesson-actions">
              <button data-lesson-action="edit" data-id="${escapeHTML(lesson.id)}">Edit</button>
              <button data-lesson-action="toggle" data-status="${lesson.status === "published" ? "draft" : "published"}" data-id="${escapeHTML(lesson.id)}">
                ${lesson.status === "published" ? "Unpublish" : "Publish"}
              </button>
              <button class="danger" data-lesson-action="delete" data-id="${escapeHTML(lesson.id)}">Delete</button>
            </div>
          </td>
        </tr>
      `).join("");

    } catch (error) {
      console.error("Lesson load error:", error);
      rows.innerHTML = `<tr><td colspan="7">Unable to load lessons. Check Firestore permissions.</td></tr>`;
      showMessage(error.message || "Could not load lessons.", true);
    }
  }

  async function handleLessonAction(event) {
    const button = event.target.closest("[data-lesson-action]");
    if (!button) return;

    if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) {
      showMessage("Administrator verification failed.", true);
      return;
    }

    if (!selectedCourseId) return;

    const id = button.dataset.id;
    const action = button.dataset.lessonAction;

    if (!id || !["edit", "toggle", "delete"].includes(action)) return;

    const ref = db.collection("academyCourses")
      .doc(selectedCourseId)
      .collection("lessons")
      .doc(id);

    button.disabled = true;

    try {
      const snapshot = await ref.get();
      if (!snapshot.exists) throw new Error("This lesson no longer exists.");

      const lesson = snapshot.data();

      if (action === "edit") {
        $("lessonId").value = id;
        $("lessonTitle").value = lesson.title || "";
        $("lessonType").value = lesson.type || "text";
        $("lessonVideoUrl").value = lesson.videoUrl || "";
        $("lessonContent").value = lesson.content || "";
        $("lessonResourceUrl").value = lesson.resourceUrl || "";
        $("lessonDuration").value = lesson.durationMinutes ?? 0;
        $("lessonSortOrder").value = lesson.sortOrder ?? 1;
        $("lessonStatus").value = lesson.status || "draft";
        $("lessonFreePreview").checked = Boolean(lesson.isFreePreview);
        $("lessonFormHeading").textContent = "Edit lesson";
        $("lessonSaveButton").textContent = "Update lesson";
        $("lessonCancelEdit").hidden = false;
        $("lessonTitle").scrollIntoView({ behavior: "smooth", block: "center" });
        showMessage("Lesson loaded. Make your changes and select Update lesson.");
        return;
      }

      if (action === "delete") {
        if (!confirm("Permanently delete this lesson? This cannot be undone.")) return;
        await ref.delete();
        showMessage("Lesson deleted.");
      }

      if (action === "toggle") {
        const status = button.dataset.status;
        if (!["draft", "published"].includes(status)) return;
        if (!confirm(`Are you sure you want to ${status === "published" ? "publish" : "unpublish"} this lesson?`)) return;

        await ref.update({
          status,
          updatedAt: stamp(),
          updatedBy: auth.currentUser.uid
        });

        showMessage(status === "published" ? "Lesson published." : "Lesson unpublished.");
      }

      await loadLessons();

    } catch (error) {
      console.error("Lesson action error:", error);
      showMessage(error.message || "Could not complete this action.", true);
    } finally {
      button.disabled = false;
    }
  }

  function start() {
    if (!auth.currentUser || auth.currentUser.uid !== ADMIN_UID) return;

    const observer = new MutationObserver(() => installPanel());
    const section = $("module-academy");

    if (section) {
      observer.observe(section, { childList: true, subtree: true });
      installPanel();
    }
  }

  auth.onAuthStateChanged(user => {
    if (user && user.uid === ADMIN_UID) start();
  });

})();
