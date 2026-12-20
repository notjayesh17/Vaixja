import {
  Atom,
  BookOpen,
  Brain,
  Calculator,
  Code,
  FlaskConical,
  Globe,
  Landmark,
  Microscope,
  Music,
  PenTool,
  Scale,
} from 'lucide-react';

export function SubjectIcon({
  iconKey,
  className = 'h-4 w-4',
  color,
}: {
  iconKey: string;
  className?: string;
  color?: string;
}) {
  const style = color ? { color } : undefined;
  switch (iconKey) {
    case 'calculator':
      return <Calculator className={className} style={style} />;
    case 'flask-conical':
      return <FlaskConical className={className} style={style} />;
    case 'atom':
      return <Atom className={className} style={style} />;
    case 'code':
      return <Code className={className} style={style} />;
    case 'globe':
      return <Globe className={className} style={style} />;
    case 'landmark':
      return <Landmark className={className} style={style} />;
    case 'pen-tool':
      return <PenTool className={className} style={style} />;
    case 'music':
      return <Music className={className} style={style} />;
    case 'brain':
      return <Brain className={className} style={style} />;
    case 'microscope':
      return <Microscope className={className} style={style} />;
    case 'scale':
      return <Scale className={className} style={style} />;
    case 'book-open':
    default:
      return <BookOpen className={className} style={style} />;
  }
}
