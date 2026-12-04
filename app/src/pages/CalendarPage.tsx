import { Card, Page } from "../components/ui.tsx";

export function CalendarPage() {
  return (
    <Page title="Calendar" intro="Both of your calendars in one place, read-only.">
      <Card title="Not connected yet">
        <p>
          Cody will read the calendars you share with its own Gmail account. It never signs in to
          yours. Once that's set up, this page shows the week ahead and flags double bookings.
        </p>
      </Card>
    </Page>
  );
}
