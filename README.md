 <div align="center">
  <img src="images/salora/banner3.png" alt="Salora Logo" width="100%" />

  <br />
  <br />

  <p>
    <a href="https://github.com/Salora-Software/Salora/blob/main/LICENSE">
      <img src="https://img.shields.io/badge/License-AGPLv3-blue.svg?style=flat-square" alt="License: AGPLv3">
    </a>
    <a href="https://github.com/Salora-Software/Salora/pulls">
      <img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square" alt="PRs Welcome">
    </a>
    <a href="https://docs.salora.app/docs">
      <img src="https://img.shields.io/badge/Docs-available-orange.svg?style=flat-square" alt="Documentation">
    </a>
  </p>
</div>

---

# Salora Core

> **Note:** Salora Core is currently in active development (Alpha). Features, database schemas, and APIs may change as development continues.

Salora is an open-source booking and management system built for service-based businesses. It provides the foundation for appointment scheduling, customer management, employee scheduling, and booking integrations.

The project started in the Netherlands and is currently focused on the Dutch market. Internationalization (i18n) is also being developed to make the platform suitable for a wider audience.

## Features

- **Booking Widget:** Integrate a booking interface into existing websites or custom applications.
- **Availability Engine:** Handle real-time availability, dynamic time-slot generation, and booking conflicts.
- **Employee Scheduling:** Manage multiple employees, working hours, breaks, and service assignments.
- **Customer Management:** Keep track of appointments, customer details, and booking history.
- **Service Management:** Configure services, durations, pricing, and employee assignments.
- **Dashboard:** Manage bookings and business settings from a central place.
- **Cloudflare Workers:** Run the application on Cloudflare's edge infrastructure.

## Tech Stack

Salora is built using:

- **Frontend:** SvelteKit with TypeScript
- **Runtime:** Cloudflare Workers
- **API:** tRPC
- **Database:** Cloudflare D1 with Drizzle ORM
- **Storage:** Cloudflare R2
- **Package Manager:** Bun
- **Documentation:** Fumadocs with MDX

## Deployment

Salora Core is designed to run on Cloudflare Workers. Cloudflare provides the runtime and infrastructure used by the application.

The recommended way to deploy is through Cloudflare's deployment flow.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Salora-Software/Salora)

For local development, the Worker can also be run in a local environment. Tools such as [Cell](https://celld.dev/) can be used to work with the project without deploying it to Cloudflare.

See the [installation documentation](https://docs.salora.app/docs/installation) for more information.

## Documentation

For installation instructions, configuration, API usage, and examples, visit the official documentation:

**[https://docs.salora.app/docs](https://docs.salora.app/docs)**

## Contributing

Contributions are welcome! Feel free to open an issue or submit a pull request if you have suggestions, find a bug, or want to improve the project.

## License

Salora Core is licensed under the **AGPLv3 License**.

If you modify and host this software over a network, the AGPLv3 requires you to make the corresponding source code available under the same license.

See the [LICENSE](https://github.com/Salora-Software/Salora/blob/main/LICENSE) file for the full license terms.
