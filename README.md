# sen-lab-classes-service

> 🎓 **Service de gestion des classes et des assignations TPs** Sen Lab Visa.

**Port** : `3004` · **Schéma BDD** : `classes_svc`

---

## Rôle

Gère :
- Les **classes** créées par les enseignants (ex: "3ème B 2025-2026")
- Le **code de classe** (ex: `PHY3EM-XK42`) qu'un élève saisit pour rejoindre
- La **whitelist** des identifiants élèves autorisés (sécurise l'inscription)
- Les **assignations** : quels TPs sont à faire par quelle classe + dates limites
- Les **inscriptions** : quels élèves sont dans quelle classe

## Endpoints principaux

| Méthode | Route | Rôles |
|---|---|---|
| `GET`  | `/classes` | sysadmin/admin/teacher |
| `POST` | `/classes` | teacher/admin |
| `GET`  | `/classes/my-assignments` | student |
| `POST` | `/classes/join` | student (avec code) |
| `POST` | `/classes/:id/regenerate-code` | teacher/admin |
| `POST` | `/classes/:id/whitelist` | teacher/admin |
| `POST` | `/classes/:id/assignments` | teacher/admin |
| `DELETE`| `/classes/assignments/:id` | teacher/admin |
| `POST` | `/classes/:id/students` | teacher/admin |
| `DELETE`| `/classes/:id/students/:studentId` | teacher/admin |

## Modèles

```ts
Class {
  id, name, academicYear, gradeLevel, subject,
  joinCode, whitelist, teacherId, schoolId
}

Assignment {
  id, classId, simulationId, dueAt
}

ClassStudent {
  classId, studentId
}
```

---

## Stack

- **NestJS 10**
- **Prisma 5** (PostgreSQL)

## Variables d'environnement

```env
PORT=3004
DATABASE_URL=postgresql://senlab:...@postgres:5432/senlab?schema=classes_svc
JWT_SECRET=...
```

## Lancement

```bash
pnpm install
pnpm prisma:generate
pnpm start:dev
```

## Lien parent

🔗 [`sen-lab-infra`](https://github.com/senlabvisa/sen-lab-infra)
