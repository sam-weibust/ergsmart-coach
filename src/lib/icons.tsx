/**
 * CrewSync icon set: Phosphor (phosphor-icons.com), one family for the whole app.
 *
 * Components import icons from "@/lib/icons" by the names they already used
 * (the old lucide names), and every one of them draws a Phosphor glyph. Why
 * Phosphor: it is drawn on a 256 grid with six real weights, so an active tab
 * can switch to the filled cut instead of just thickening a stroke, and it is
 * not the shadcn default set that makes generated apps look alike.
 *
 * Weight rules (house style):
 * - regular everywhere by default;
 * - "fill" for the active item in navigation and for filled states (a starred
 *   item, a selected rating): pass weight="fill", or fill="currentColor";
 * - "bold" only for tiny icons (12px) that need to survive small sizes:
 *   strokeWidth >= 2.25 maps to bold.
 * Never mix in emoji or another icon family.
 */
import { forwardRef, type ForwardRefExoticComponent, type RefAttributes } from "react";
import type { Icon as PhosphorIcon, IconProps, IconWeight } from "@phosphor-icons/react";
import {
  AppleLogoIcon,
  ArrowBendUpLeftIcon,
  ArrowCounterClockwiseIcon,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowSquareOutIcon,
  ArrowUpIcon,
  ArrowsClockwiseIcon,
  ArrowsInIcon,
  ArrowsLeftRightIcon,
  ArrowsOutIcon,
  BarbellIcon,
  BarcodeIcon,
  BarricadeIcon,
  BatteryHighIcon,
  BellIcon,
  BellSlashIcon,
  BicycleIcon,
  BluetoothIcon,
  BoatIcon,
  BookBookmarkIcon,
  BookOpenIcon,
  BookmarkSimpleIcon,
  BrainIcon,
  BuildingsIcon,
  CalculatorIcon,
  CalendarIcon,
  CalendarBlankIcon,
  CalendarCheckIcon,
  CalendarDotsIcon,
  CameraIcon,
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CaretUpIcon,
  ChartBarIcon,
  ChatCenteredTextIcon,
  ChatCircleIcon,
  ChatTextIcon,
  CheckIcon,
  CheckCircleIcon,
  ChefHatIcon,
  CircleIcon,
  CircleNotchIcon,
  ClipboardIcon,
  ClipboardTextIcon,
  ClockIcon,
  ClockCounterClockwiseIcon,
  CloudIcon,
  CloudRainIcon,
  CloudSnowIcon,
  ColumnsIcon,
  ConfettiIcon,
  CopyIcon,
  CrownIcon,
  CurrencyDollarIcon,
  DatabaseIcon,
  DeviceMobileIcon,
  DotIcon,
  DotsSixVerticalIcon,
  DotsThreeIcon,
  DownloadIcon,
  DropIcon,
  EnvelopeIcon,
  EyeIcon,
  EyeSlashIcon,
  FileImageIcon,
  FileTextIcon,
  FileXlsIcon,
  FlagIcon,
  FlameIcon,
  FloppyDiskIcon,
  FlowerIcon,
  FolderOpenIcon,
  ForkKnifeIcon,
  FunnelIcon,
  GaugeIcon,
  GearIcon,
  GearSixIcon,
  GiftIcon,
  GitDiffIcon,
  GlobeIcon,
  GraduationCapIcon,
  GrainsIcon,
  GridNineIcon,
  HamburgerIcon,
  HeartIcon,
  HeartbeatIcon,
  HouseIcon,
  ImageIcon,
  ImageSquareIcon,
  InfoIcon,
  InstagramLogoIcon,
  KanbanIcon,
  LightbulbIcon,
  LightningIcon,
  LinkIcon,
  LinkSimpleIcon,
  ListIcon,
  ListPlusIcon,
  LockIcon,
  MagicWandIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  MapTrifoldIcon,
  MedalIcon,
  MegaphoneIcon,
  MinusIcon,
  MonitorIcon,
  MoonIcon,
  NotePencilIcon,
  PaletteIcon,
  PaperPlaneRightIcon,
  PencilIcon,
  PencilLineIcon,
  PencilSimpleIcon,
  PersonIcon,
  PhoneIcon,
  PlayIcon,
  PlugsConnectedIcon,
  PlusIcon,
  PlusCircleIcon,
  PrinterIcon,
  ProhibitIcon,
  PulseIcon,
  PushPinIcon,
  QuestionIcon,
  RadioIcon,
  RobotIcon,
  SailboatIcon,
  ScalesIcon,
  ScanIcon,
  ShareNetworkIcon,
  ShieldIcon,
  ShieldCheckIcon,
  SidebarSimpleIcon,
  SignOutIcon,
  SlidersHorizontalIcon,
  SnowflakeIcon,
  SparkleIcon,
  SquareIcon,
  SquaresFourIcon,
  StackIcon,
  StarIcon,
  StudentIcon,
  SunIcon,
  SwordIcon,
  TargetIcon,
  ThumbsUpIcon,
  TimerIcon,
  ToggleLeftIcon,
  ToggleRightIcon,
  TrashIcon,
  TrendDownIcon,
  TrendUpIcon,
  TrophyIcon,
  UploadIcon,
  UserIcon,
  UserCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
  VideoIcon,
  WarningIcon,
  WarningCircleIcon,
  WavesIcon,
  WifiSlashIcon,
  WindIcon,
  WrenchIcon,
  XIcon,
  XCircleIcon,
  XLogoIcon,
  YoutubeLogoIcon,
} from "@phosphor-icons/react";

export interface LucideProps extends Omit<IconProps, "weight"> {
  /** Kept for old call sites: maps onto a Phosphor weight (see above). */
  strokeWidth?: number | string;
  absoluteStrokeWidth?: boolean;
  weight?: IconWeight;
}
export type LucideIcon = ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;
export type AppIcon = LucideIcon;

function make(Glyph: PhosphorIcon, name: string): LucideIcon {
  const C = forwardRef<SVGSVGElement, LucideProps>(function AppIcon(
    { strokeWidth, absoluteStrokeWidth: _abs, weight, fill, size = 24, ...rest },
    ref,
  ) {
    let w: IconWeight = weight ?? "regular";
    if (!weight) {
      if (fill && fill !== "none" && fill !== "transparent") w = "fill";
      else if (Number(strokeWidth ?? 1.5) >= 2.25) w = "bold";
    }
    return <Glyph ref={ref} size={size} weight={w} {...rest} />;
  });
  C.displayName = name;
  return C;
}

export const Activity = make(PulseIcon, "Activity");
export const AlertCircle = make(WarningCircleIcon, "AlertCircle");
export const AlertTriangle = make(WarningIcon, "AlertTriangle");
export const Apple = make(AppleLogoIcon, "Apple");
export const ArrowDown = make(ArrowDownIcon, "ArrowDown");
export const ArrowLeft = make(ArrowLeftIcon, "ArrowLeft");
export const ArrowLeftRight = make(ArrowsLeftRightIcon, "ArrowLeftRight");
export const ArrowRight = make(ArrowRightIcon, "ArrowRight");
export const ArrowUp = make(ArrowUpIcon, "ArrowUp");
export const Award = make(MedalIcon, "Award");
export const Ban = make(ProhibitIcon, "Ban");
export const BarChart3 = make(ChartBarIcon, "BarChart3");
export const Battery = make(BatteryHighIcon, "Battery");
export const Beef = make(HamburgerIcon, "Beef");
export const Bell = make(BellIcon, "Bell");
export const BellOff = make(BellSlashIcon, "BellOff");
export const Bike = make(BicycleIcon, "Bike");
export const Bluetooth = make(BluetoothIcon, "Bluetooth");
export const BookOpen = make(BookOpenIcon, "BookOpen");
export const BookTemplate = make(BookBookmarkIcon, "BookTemplate");
export const BookmarkPlus = make(BookmarkSimpleIcon, "BookmarkPlus");
export const Bot = make(RobotIcon, "Bot");
export const Brain = make(BrainIcon, "Brain");
export const Building2 = make(BuildingsIcon, "Building2");
export const Calculator = make(CalculatorIcon, "Calculator");
export const Calendar = make(CalendarIcon, "Calendar");
export const CalendarCheck = make(CalendarCheckIcon, "CalendarCheck");
export const CalendarDays = make(CalendarDotsIcon, "CalendarDays");
export const CalendarRange = make(CalendarBlankIcon, "CalendarRange");
export const Camera = make(CameraIcon, "Camera");
export const Check = make(CheckIcon, "Check");
export const CheckCircle = make(CheckCircleIcon, "CheckCircle");
export const CheckCircle2 = make(CheckCircleIcon, "CheckCircle2");
export const ChefHat = make(ChefHatIcon, "ChefHat");
export const ChevronDown = make(CaretDownIcon, "ChevronDown");
export const ChevronLeft = make(CaretLeftIcon, "ChevronLeft");
export const ChevronRight = make(CaretRightIcon, "ChevronRight");
export const ChevronUp = make(CaretUpIcon, "ChevronUp");
export const Circle = make(CircleIcon, "Circle");
export const Clipboard = make(ClipboardIcon, "Clipboard");
export const ClipboardList = make(ClipboardTextIcon, "ClipboardList");
export const Clock = make(ClockIcon, "Clock");
export const Cloud = make(CloudIcon, "Cloud");
export const CloudRain = make(CloudRainIcon, "CloudRain");
export const CloudSnow = make(CloudSnowIcon, "CloudSnow");
export const Construction = make(BarricadeIcon, "Construction");
export const Copy = make(CopyIcon, "Copy");
export const Crown = make(CrownIcon, "Crown");
export const Database = make(DatabaseIcon, "Database");
export const DollarSign = make(CurrencyDollarIcon, "DollarSign");
export const Dot = make(DotIcon, "Dot");
export const Download = make(DownloadIcon, "Download");
export const Droplets = make(DropIcon, "Droplets");
export const Dumbbell = make(BarbellIcon, "Dumbbell");
export const Edit2 = make(PencilSimpleIcon, "Edit2");
export const ExternalLink = make(ArrowSquareOutIcon, "ExternalLink");
export const Eye = make(EyeIcon, "Eye");
export const EyeOff = make(EyeSlashIcon, "EyeOff");
export const FileImage = make(FileImageIcon, "FileImage");
export const FileSpreadsheet = make(FileXlsIcon, "FileSpreadsheet");
export const FileText = make(FileTextIcon, "FileText");
export const Filter = make(FunnelIcon, "Filter");
export const Flag = make(FlagIcon, "Flag");
export const Flame = make(FlameIcon, "Flame");
export const Flower2 = make(FlowerIcon, "Flower2");
export const FolderOpen = make(FolderOpenIcon, "FolderOpen");
export const Gauge = make(GaugeIcon, "Gauge");
export const Gift = make(GiftIcon, "Gift");
export const GitCompare = make(GitDiffIcon, "GitCompare");
export const Globe = make(GlobeIcon, "Globe");
export const GraduationCap = make(GraduationCapIcon, "GraduationCap");
export const Grid3x3 = make(GridNineIcon, "Grid3x3");
export const GripVertical = make(DotsSixVerticalIcon, "GripVertical");
export const Heart = make(HeartIcon, "Heart");
export const HeartPulse = make(HeartbeatIcon, "HeartPulse");
export const HelpCircle = make(QuestionIcon, "HelpCircle");
export const History = make(ClockCounterClockwiseIcon, "History");
export const Home = make(HouseIcon, "Home");
export const Image = make(ImageIcon, "Image");
export const ImagePlus = make(ImageSquareIcon, "ImagePlus");
export const Info = make(InfoIcon, "Info");
export const Instagram = make(InstagramLogoIcon, "Instagram");
export const Kanban = make(KanbanIcon, "Kanban");
export const Layers = make(StackIcon, "Layers");
export const LayoutDashboard = make(SquaresFourIcon, "LayoutDashboard");
export const LayoutGrid = make(SquaresFourIcon, "LayoutGrid");
export const Lightbulb = make(LightbulbIcon, "Lightbulb");
export const Link = make(LinkIcon, "Link");
export const Link2 = make(LinkSimpleIcon, "Link2");
export const List = make(ListIcon, "List");
export const ListPlus = make(ListPlusIcon, "ListPlus");
export const Loader2 = make(CircleNotchIcon, "Loader2");
export const Lock = make(LockIcon, "Lock");
export const LogOut = make(SignOutIcon, "LogOut");
export const Mail = make(EnvelopeIcon, "Mail");
export const Map = make(MapTrifoldIcon, "Map");
export const MapPin = make(MapPinIcon, "MapPin");
export const Maximize2 = make(ArrowsOutIcon, "Maximize2");
export const Medal = make(MedalIcon, "Medal");
export const Megaphone = make(MegaphoneIcon, "Megaphone");
export const Menu = make(ListIcon, "Menu");
export const MessageCircle = make(ChatCircleIcon, "MessageCircle");
export const MessageSquare = make(ChatTextIcon, "MessageSquare");
export const MessageSquarePlus = make(ChatCenteredTextIcon, "MessageSquarePlus");
export const Minimize2 = make(ArrowsInIcon, "Minimize2");
export const Minus = make(MinusIcon, "Minus");
export const Monitor = make(MonitorIcon, "Monitor");
export const Moon = make(MoonIcon, "Moon");
export const MoreHorizontal = make(DotsThreeIcon, "MoreHorizontal");
export const Palette = make(PaletteIcon, "Palette");
export const PanelLeft = make(SidebarSimpleIcon, "PanelLeft");
export const PartyPopper = make(ConfettiIcon, "PartyPopper");
export const PenSquare = make(NotePencilIcon, "PenSquare");
export const Pencil = make(PencilIcon, "Pencil");
export const PencilLine = make(PencilLineIcon, "PencilLine");
export const PersonStanding = make(PersonIcon, "PersonStanding");
export const Phone = make(PhoneIcon, "Phone");
export const Pin = make(PushPinIcon, "Pin");
export const Play = make(PlayIcon, "Play");
export const Plus = make(PlusIcon, "Plus");
export const PlusCircle = make(PlusCircleIcon, "PlusCircle");
export const Printer = make(PrinterIcon, "Printer");
export const Radio = make(RadioIcon, "Radio");
export const RefreshCw = make(ArrowsClockwiseIcon, "RefreshCw");
export const Reply = make(ArrowBendUpLeftIcon, "Reply");
export const RotateCcw = make(ArrowCounterClockwiseIcon, "RotateCcw");
export const Sailboat = make(SailboatIcon, "Sailboat");
export const Save = make(FloppyDiskIcon, "Save");
export const Scale = make(ScalesIcon, "Scale");
export const Scan = make(ScanIcon, "Scan");
export const ScanBarcode = make(BarcodeIcon, "ScanBarcode");
export const School = make(StudentIcon, "School");
export const Search = make(MagnifyingGlassIcon, "Search");
export const Send = make(PaperPlaneRightIcon, "Send");
export const Settings = make(GearIcon, "Settings");
export const Settings2 = make(GearSixIcon, "Settings2");
export const Share2 = make(ShareNetworkIcon, "Share2");
export const Shield = make(ShieldIcon, "Shield");
export const ShieldCheck = make(ShieldCheckIcon, "ShieldCheck");
export const Ship = make(BoatIcon, "Ship");
export const SlidersHorizontal = make(SlidersHorizontalIcon, "SlidersHorizontal");
export const Smartphone = make(DeviceMobileIcon, "Smartphone");
export const Snowflake = make(SnowflakeIcon, "Snowflake");
export const Sparkles = make(SparkleIcon, "Sparkles");
export const SplitSquareVertical = make(ColumnsIcon, "SplitSquareVertical");
export const Square = make(SquareIcon, "Square");
export const Star = make(StarIcon, "Star");
export const Sun = make(SunIcon, "Sun");
export const Swords = make(SwordIcon, "Swords");
export const Target = make(TargetIcon, "Target");
export const ThumbsUp = make(ThumbsUpIcon, "ThumbsUp");
export const Timer = make(TimerIcon, "Timer");
export const ToggleLeft = make(ToggleLeftIcon, "ToggleLeft");
export const ToggleRight = make(ToggleRightIcon, "ToggleRight");
export const Trash2 = make(TrashIcon, "Trash2");
export const TrendingDown = make(TrendDownIcon, "TrendingDown");
export const TrendingUp = make(TrendUpIcon, "TrendingUp");
export const Trophy = make(TrophyIcon, "Trophy");
export const Twitter = make(XLogoIcon, "Twitter");
export const Unplug = make(PlugsConnectedIcon, "Unplug");
export const Upload = make(UploadIcon, "Upload");
export const User = make(UserIcon, "User");
export const UserCheck = make(UserCheckIcon, "UserCheck");
export const UserMinus = make(UserMinusIcon, "UserMinus");
export const UserPlus = make(UserPlusIcon, "UserPlus");
export const Users = make(UsersIcon, "Users");
export const Utensils = make(ForkKnifeIcon, "Utensils");
export const UtensilsCrossed = make(ForkKnifeIcon, "UtensilsCrossed");
export const Video = make(VideoIcon, "Video");
export const Wand2 = make(MagicWandIcon, "Wand2");
export const Waves = make(WavesIcon, "Waves");
export const Weight = make(BarbellIcon, "Weight");
export const Wheat = make(GrainsIcon, "Wheat");
export const WifiOff = make(WifiSlashIcon, "WifiOff");
export const Wind = make(WindIcon, "Wind");
export const Wrench = make(WrenchIcon, "Wrench");
export const X = make(XIcon, "X");
export const XCircle = make(XCircleIcon, "XCircle");
export const Youtube = make(YoutubeLogoIcon, "Youtube");
export const Zap = make(LightningIcon, "Zap");
