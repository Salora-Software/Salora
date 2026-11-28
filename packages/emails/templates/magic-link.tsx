import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import {
  main,
  container,
  box,
  hr,
  headingStyle,
  paragraph,
  button,
} from "./lib/styles";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";

export interface MagicLinkEmailProps {
  previewText?: string;
  logoUrl?: string;
  companyName?: string;
  companyAddress?: string;
  heading?: string;
  content?: string;
  buttonText?: string;
  buttonLink?: string;
}

export const MagicLinkEmail = ({
  previewText = "Je verificatielink",
  logoUrl = "https://cdn.salora.app/storage/unnamed.png",
  companyName = "Salora",
  companyAddress = "",
  heading = "Verifieer je e-mailadres",
  content = "Klik op de knop hieronder om in te loggen bij je klantenportaal.\n\nDeze link is 24 uur geldig. Heb je dit niet aangevraagd? Dan kun je deze e-mail veilig negeren.",
  buttonText = "Inloggen",
  buttonLink = "https://jouw-app.com",
}: MagicLinkEmailProps) => {
  return (
    <Html>
      <Head />
      <Body style={main}>
        <Preview>{previewText}</Preview>
        <Container style={container}>
          <Section style={box}>
            <Header logoUrl={logoUrl} companyName={companyName} />
            <Hr style={hr} />
            <Text style={headingStyle}>{heading}</Text>
            <Text style={{ ...paragraph, whiteSpace: "pre-wrap" }}>
              {content}
            </Text>
            <Button style={button} href={buttonLink}>
              {buttonText}
            </Button>
            <Hr style={hr} />
            <Footer companyName={companyName} companyAddress={companyAddress} />
          </Section>
        </Container>
      </Body>
    </Html>
  );
};

export default MagicLinkEmail;
