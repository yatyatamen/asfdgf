  const departments = [
    {
      name: "R&D Base",
      code: "R&D",
      description: "Research and H-001 investigation",
      location: "B07",
    },
    {
      name: "Cyber Base",
      code: "CYBER",
      description: "GRINCH and digital investigation",
      location: "Second Floor Large Room",
    },
    {
      name: "Security Base",
      code: "WC",
      location: "Welcome Centre — First Floor",
    },
    {
      name: "Infrastructure Base",
      code: "INFRA",
      location: "Bridge Area — Second Floor",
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
            <p>Public department coordination points.</p>
          </div>
          <span className="status-badge stable">4 DEPARTMENTS</span>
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
            </article>
          ))}
        </section>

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
