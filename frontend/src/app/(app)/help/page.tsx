import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const tutorials = [
  {
    title: "Set up your fitness center",
    minutes: 5,
    steps: [
      "Open Fitness Center → My Fitness Centers and confirm the name, address and contact details.",
      "Open Fitness Center Settings to choose app permissions, biometric options and dashboard preferences.",
      "Set invoice and receipt prefixes under Fitness Center Invoice Settings before recording the first payment.",
      "Add staff and trainers, then review their access under Staff Access Control."
    ]
  },
  {
    title: "Add a member and sell a membership",
    minutes: 6,
    steps: [
      "Use Members → Add Member for the full form, or Add Quick Member for a name and phone at the desk.",
      "A member without a plan stays an Enquiry. Assign a plan from the member profile or use Quick Billing.",
      "Pick the plan, start date, trainer and payment mode. The receipt is created at the same time.",
      "Print or download the receipt from the receipt page. The member becomes Active automatically."
    ]
  },
  {
    title: "Collect a payment or renewal",
    minutes: 4,
    steps: [
      "Open Memberships → Subscriptions and find the member, or search by mobile from the top bar.",
      "Use Renew on the member profile to add a new subscription period.",
      "Use Receive Payment for a balance payment. The receipt register updates immediately.",
      "Check Accounts → Balance Due Register to follow up on outstanding amounts."
    ]
  },
  {
    title: "Run attendance and classes",
    minutes: 5,
    steps: [
      "Open Attendance → Client Attendance and search the member to check them in.",
      "Batches & Classes → Class Calendar shows scheduled sessions. Open a session to book or cancel members.",
      "Use Class Attendance to mark who attended, and Waiting List to fill freed seats.",
      "The Check-ins Leaderboard shows the most consistent members for the month."
    ]
  },
  {
    title: "Send messages",
    minutes: 3,
    steps: [
      "Notification & WhatsApp → Notification queues an in-app message for a member group.",
      "WhatsApp Settings chooses which events create a message and stores the templates.",
      "Messages History shows every row and its status. Re-queue resets local status only.",
      "Delivery depends on the server setting: MESSAGING_PROVIDER=outbox keeps rows local; MESSAGING_PROVIDER=http posts them to the configured webhook."
    ]
  },
  {
    title: "Read your reports",
    minutes: 4,
    steps: [
      "Accounts contains receipt, subscription, tax, balance and payroll registers.",
      "Analysis contains traffic, collection, conversion and profit reports.",
      "Every register has a date range, search and CSV export.",
      "Figures come from the local database. Empty registers mean no matching records yet, not a failed report."
    ]
  }
];

const faqs = [
  {
    question: "Why does a new member show as an Enquiry?",
    answer:
      "A member becomes Active when a membership plan is assigned. Adding a name and phone alone keeps them in the enquiry pipeline so the front desk can follow up."
  },
  {
    question: "Where do receipts get their numbers?",
    answer:
      "Receipt and invoice numbers come from the payment counter in the local database. Invoice Settings stores the preferred prefix, width and restart period for future numbering."
  },
  {
    question: "Can I delete a fitness center?",
    answer:
      "This build does not delete branches because that would remove members, payments and attendance. Edit the branch details instead. A production deployment should archive a branch rather than delete it."
  },
  {
    question: "Why are messages marked queued?",
    answer:
      "Queued means the message is saved and waiting for delivery. With MESSAGING_PROVIDER=outbox nothing leaves the server. With MESSAGING_PROVIDER=http the delivery worker posts it to the webhook and marks it sent or failed."
  },
  {
    question: "How do I change the currency?",
    answer:
      "Currency Setting saves the branch currency and tax percentage. Amounts are stored in paise. This build still formats totals in INR, so use the setting as a stored preference, not a live conversion."
  },
  {
    question: "How do I give a staff member access?",
    answer:
      "Create the account under Staff → Add Staff Account, then open Staff Access Control and tick the areas they may use. Owners always have full access."
  },
  {
    question: "Can I import members?",
    answer:
      "Member import is not part of this build. Add members individually or use the quick member form, then assign plans from Quick Billing."
  },
  {
    question: "Where is the data stored?",
    answer:
      "In PostgreSQL on the server that runs the API. Backups are taken from the database, not from a file on a workstation."
  },
  {
    question: "Why is a report empty?",
    answer:
      "Reports only show records inside the selected date range. Widen the dates or clear the search. Registers that depend on a workflow stay empty until that workflow is used."
  },
  {
    question: "What happens when I deactivate a plan or service?",
    answer:
      "It stays in historical receipts and subscriptions but is no longer offered for new sales. Existing members keep their current plan until it ends."
  }
];

export default function HelpPage() {
  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Help &amp; FAQ</h1>
        <p className="text-sm text-muted-foreground">
          Short tutorials and answers to the questions the front desk asks most.
        </p>
      </div>

      <section aria-labelledby="tutorials-heading" className="space-y-4">
        <h2 id="tutorials-heading" className="text-lg font-semibold tracking-tight">
          Tutorial videos
        </h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tutorials.map((tutorial) => (
            <Card key={tutorial.title} className="h-full">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <CardTitle>{tutorial.title}</CardTitle>
                  <Badge variant="outline" className="shrink-0">
                    {tutorial.minutes} min
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <ol className="list-decimal space-y-2 pl-4 text-sm text-muted-foreground">
                  {tutorial.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="faq-heading" className="space-y-4">
        <h2 id="faq-heading" className="text-lg font-semibold tracking-tight">
          Frequently asked questions
        </h2>
        <div className="space-y-3">
          {faqs.map((faq, index) => (
            <details
              key={faq.question}
              open={index === 0}
              className="group rounded-xl border px-4 py-3"
            >
              <summary className="cursor-pointer text-sm font-medium marker:text-muted-foreground">
                {faq.question}
              </summary>
              <p className="pt-2 text-sm text-muted-foreground">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
