import { requireAuth } from "../auth.js";
import { rupeesToPaise, paiseInput } from "../lib/money.js";
import { audit } from "../lib/audit.js";
import { flash, pageParams, validate } from "./_helpers.js";

function fieldValue(field, body) {
  const raw = body[field.name];
  if (field.type === "checkbox") return raw ? 1 : 0;
  if (field.type === "money") return rupeesToPaise(raw);
  if (field.type === "number") return raw === "" || raw === undefined ? 0 : Number(raw);
  if (raw === undefined) return field.default ?? null;
  return String(raw).trim() || field.default || null;
}

function fieldOptions(field, db) {
  if (typeof field.options === "function") return field.options(db);
  return field.options || [];
}

export function mountCrud(app, config) {
  const db = () => app.locals.db;
  const {
    listPath,
    createPath,
    editBase = createPath.replace(/\/$/, ""),
    table,
    title,
    singular = title.replace(/s$/, ""),
    description = "",
    branchScoped = true,
    baseWhere = null,
    insertDefaults = {},
    orderBy = "id DESC",
    columns = [],
    fields = [],
    searchColumns = [],
    softDelete = false,
    allowDelete = true,
    canCreate = true,
    canEdit = true
  } = config;

  function listRows(req) {
    const where = [];
    const params = [];
    if (branchScoped) {
      where.push("branch_id = ?");
      params.push(req.user.branch_id);
    }
    if (baseWhere) where.push(`(${baseWhere})`);
    const search = String(req.query.q || "").trim();
    if (search && searchColumns.length) {
      where.push("(" + searchColumns.map((c) => `${c} LIKE ?`).join(" OR ") + ")");
      for (const _ of searchColumns) params.push(`%${search}%`);
    }
    const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const { page, limit, offset } = pageParams(req);
    const total = db().prepare(`SELECT COUNT(*) AS n FROM ${table} ${sqlWhere}`).get(...params).n;
    const rows = db()
      .prepare(`SELECT * FROM ${table} ${sqlWhere} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);
    return { rows, total, page, limit, search };
  }

  app.get(listPath, requireAuth, (req, res) => {
    const data = listRows(req);
    res.render("pages/crud-list.ejs", {
      title,
      description,
      singular,
      listPath,
      createPath,
      editBase,
      columns,
      allowDelete,
      canCreate,
      canEdit,
      ...data
    });
  });

  if (canCreate) {
    app.get(createPath, requireAuth, (req, res) => {
      res.render("pages/crud-form.ejs", {
        title: `Add ${singular}`,
        singular,
        listPath,
        action: createPath,
        fields: fields.map((f) => ({ ...f, options: fieldOptions(f, db()) })),
        record: {},
        isEdit: false
      });
    });

    app.post(createPath, requireAuth, (req, res) => {
      const errors = validate(req.body, fields);
      if (errors.length) {
        return res.status(400).render("pages/crud-form.ejs", {
          title: `Add ${singular}`,
          singular,
          listPath,
          action: createPath,
          fields: fields.map((f) => ({ ...f, options: fieldOptions(f, db()) })),
          record: req.body,
          errors,
          isEdit: false
        });
      }
      const names = [];
      const values = [];
      for (const field of fields) {
        names.push(field.name);
        values.push(fieldValue(field, req.body));
      }
      for (const [key, value] of Object.entries(insertDefaults)) {
        names.push(key);
        values.push(value);
      }
      if (branchScoped) {
        names.push("branch_id");
        values.push(req.user.branch_id);
      }
      try {
        const result = db()
          .prepare(`INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`)
          .run(...values);
        audit(db(), {
          branchId: req.user.branch_id,
          userId: req.user.id,
          action: `${table}.create`,
          entity: table,
          entityId: Number(result.lastInsertRowid),
          details: { title: req.body[fields[0]?.name] || "" }
        });
        res.redirect(flash(listPath, `${singular} saved.`));
      } catch (error) {
        res.status(400).render("pages/crud-form.ejs", {
          title: `Add ${singular}`,
          singular,
          listPath,
          action: createPath,
          fields: fields.map((f) => ({ ...f, options: fieldOptions(f, db()) })),
          record: req.body,
          errors: [error.message],
          isEdit: false
        });
      }
    });
  }

  app.get(`${editBase}/:id/edit/`, requireAuth, (req, res) => {
    const record = db().prepare(`SELECT * FROM ${table} WHERE id=?`).get(req.params.id);
    if (!record) return res.status(404).render("pages/error.ejs", { title: "Not found", message: "Record not found." });
    res.render("pages/crud-form.ejs", {
      title: `Edit ${singular}`,
      singular,
      listPath,
      action: `${editBase}/${record.id}/edit/`,
      fields: fields.map((f) => ({
        ...f,
        options: fieldOptions(f, db()),
        value: f.type === "money" ? paiseInput(record[f.name]) : record[f.name]
      })),
      record,
      isEdit: true
    });
  });

  app.post(`${editBase}/:id/edit/`, requireAuth, (req, res) => {
    const record = db().prepare(`SELECT * FROM ${table} WHERE id=?`).get(req.params.id);
    if (!record) return res.status(404).render("pages/error.ejs", { title: "Not found", message: "Record not found." });
    const errors = validate(req.body, fields);
    if (errors.length) {
      return res.status(400).render("pages/crud-form.ejs", {
        title: `Edit ${singular}`,
        singular,
        listPath,
        action: `${editBase}/${record.id}/edit/`,
        fields: fields.map((f) => ({ ...f, options: fieldOptions(f, db()) })),
        record: req.body,
        errors,
        isEdit: true
      });
    }
    const sets = fields.map((f) => `${f.name}=?`);
    const values = fields.map((f) => fieldValue(f, req.body));
    db().prepare(`UPDATE ${table} SET ${sets.join(", ")} WHERE id=?`).run(...values, record.id);
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: `${table}.update`, entity: table, entityId: record.id, details: {} });
    res.redirect(flash(listPath, `${singular} updated.`));
  });

  if (allowDelete) {
    app.post(`${editBase}/:id/delete/`, requireAuth, (req, res) => {
      const record = db().prepare(`SELECT * FROM ${table} WHERE id=?`).get(req.params.id);
      if (!record) return res.redirect(flash(listPath, "Record not found.", "error"));
      try {
        if (softDelete) {
          db().prepare(`UPDATE ${table} SET active=0 WHERE id=?`).run(record.id);
        } else {
          db().prepare(`DELETE FROM ${table} WHERE id=?`).run(record.id);
        }
        audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: `${table}.delete`, entity: table, entityId: record.id, details: {} });
        res.redirect(flash(listPath, `${singular} deleted.`));
      } catch (error) {
        res.redirect(flash(listPath, `Cannot delete: ${error.message}`, "error"));
      }
    });
  }
}
