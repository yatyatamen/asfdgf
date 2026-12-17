  const departments = [
    {
      name: "R&D Base",
      code: "R&D",
      description: "Research and H-001 investigation",
      location: "B04",
      players: 5,
    },
    {
      name: "Cyber Base",
      code: "CYBER",
      description: "GRINCH and digital investigation",
      location: "B07",
      players: 5,
    },
    {
      name: "Security Base",
      code: "WC",
      location: "Welcome Centre (1F)",
      players: 5,
    },
    {
      name: "Infrastructure Base",
      code: "INFRA",
      location: "Second Floor — Bridge Area",
      players: 5,
    },
  ];

  export function DepartmentDirectory({ compact = false }: { compact?: boolean }) {
    if (compact) {
      return (
        <section aria-label="Department locations" className="compact-departments">
          <h2 className="compact-panel-label">DEPARTMENT LOCATIONS</h2>
          <div className="compact-department-grid">
            {departments.map((department) => (
              <article className="compact-department" key={department.name}>
                <span className="mono">{department.code}</span>
                <strong>{department.name}</strong>
                {department.description && (
                  <span className="compact-department-description">{department.description}</span>
                )}
                <span>{department.location}</span>
                <span>{department.players} players</span>
              </article>
            ))}
          </div>
        </section>
      );
    }

    return (
      <div className="page-shell">
        <header className="page-heading">
          <div>
            <span className="section-label">FIELD COORDINATION</span>
            <h2>Department locations</h2>
            <p>20 players · four departments of five. Department assignment organizes analysis; public clue access is shared.</p>
          </div>
          <span className="status-badge stable">20 PLAYERS · 4 × 5</span>
        </header>

        <section className="department-grid">
          {departments.map((department) => (
            <article className="department-card panel" key={department.name}>
              <div className="department-card-heading">
                <span className="mono">{department.code}</span>
              </div>
              <h2>{department.name}</h2>
              {department.description && (
                <p className="department-description">{department.description}</p>
              )}
              <p className="department-location">{department.location}</p>
              <p className="panel-copy">{department.players} players · all public clues accessible</p>
            </article>
          ))}
        </section>

        <p className="panel-copy mt-4">
          Infrastructure uses only the approved wall-side or adjacent Bridge Area station. Keep walking routes, stairs and exits clear.
        </p>
        <section className="command-centre panel">
          <div>
            <span className="section-label">SHARED COORDINATION</span>
            <h2>ROOM 215 · COMMAND CENTRE</h2>
            <p className="panel-copy">Shared operations space. Room 215 is not a fifth department.</p>
          </div>
        </section>
      </div>
    );
  }
