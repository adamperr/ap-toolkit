#!/usr/bin/perl
# Backfill for Today's report on a Mac or Linux. It prints the same lines from the same files as backfill.ps1, which
# describes them at its top, so change the two together.
# Usage: perl backfill.pl <projects folder> <since, as an ISO time> [<session id>,<session id>,...]
# Uses Perl's core alone, since some Linux systems carry none of its modules. It never writes anything.
# A file or folder that's there but can't be read stops it with an error, so days are never counted short without a word:
# the toolkit then keeps the records it has, and tries again a day later. backfill.ps1 goes on instead, and says what it
# couldn't read in its error output, which the toolkit takes the same way.
use strict;
use warnings;

my ($projects, $since, $sessions) = @ARGV;
# The folder's name as the system spells it, byte for byte, even where PERL_UNICODE has Perl decode it.
utf8::encode($projects) if defined $projects && utf8::is_utf8($projects);
my ($since_seconds) = read_time($since);
die "No projects folder or start time.\n" unless defined $projects && defined $since_seconds;
my %only = map { $_ => 1 } grep { length } split /\s*,\s*/, defined $sessions ? $sessions : '';
# Reply ids seen in main session files, so a helper file that repeats one doesn't count it twice.
my %main_ids;
my @helper_files;
binmode STDOUT;

# A time as seconds since 1970 and its fraction in 100-nanosecond ticks; empty for text that isn't one.
sub read_time {
  my ($text) = @_;
  return unless defined $text;
  my ($y, $mo, $d, $h, $mi, $s, $part, $sign, $oh, $om) =
    $text =~ /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.(\d+))?(?:Z|([+-])(\d\d):?(\d\d))$/
    or return;
  # Days since 1970, counting years from March so a leap day comes last.
  my ($year, $month) = $mo > 2 ? ($y, $mo - 3) : ($y - 1, $mo + 9);
  my $days = 365 * $year + int($year / 4) - int($year / 100) + int($year / 400) + int((153 * $month + 2) / 5) + $d - 719469;
  my $shift = defined $sign ? ($oh * 3600 + $om * 60) * ($sign eq '-' ? -1 : 1) : 0;
  my $ticks = defined $part ? substr($part . '0000000', 0, 7) : 0;
  return ($days * 86400 + $h * 3600 + $mi * 60 + $s - $shift, $ticks);
}

# Whole milliseconds from one time to another; 0 when the second is earlier or either can't be read.
sub ms_between {
  my ($from, $to) = @_;
  my @from = read_time($from);
  my @to = read_time($to);
  return 0 unless @from && @to;
  my $ms = sprintf '%.0f', ($to[0] - $from[0]) * 1000 + ($to[1] - $from[1]) / 10000;
  return $ms > 0 ? $ms : 0;
}

sub has { return index($_[0], $_[1]) >= 0 }

# The time a line was written. It comes after the reply the line carries, so the last match is the right one.
sub last_time {
  my @all = $_[0] =~ /"timestamp":"([^"]+)"/g;
  return $all[-1];
}

# A reply's id, model, and tokens: new in, re-read from cache, out, uncached in, 5-minute and 1-hour cache writes.
# Empty for a line that carries no usage.
sub read_reply {
  my ($id) = $_[0] =~ /"id":"(msg_[^"]+)"/;
  my $at = index($_[0], '"usage":{');
  return if !defined $id || $at < 0;
  my ($model) = $_[0] =~ /"message":\{[^{}]*?"model":"([^"]+)"/;
  # Error and placeholder replies name a "<synthetic>" model and carry no tokens.
  $model = '' if !defined $model || $model =~ /^</;
  my $usage = substr($_[0], $at);
  my ($in, $made, $read, $out, $hour) = map { $usage =~ /"$_":(\d+)/ ? $1 : 0 }
    qw(input_tokens cache_creation_input_tokens cache_read_input_tokens output_tokens ephemeral_1h_input_tokens);
  $hour = $made if $hour > $made;
  return ($id, $model, [$in + $made, $read, $out, $in, $made - $hour, $hour]);
}

# Adds up the replies' tokens, each reply id once.
sub total {
  my ($replies) = @_;
  my @sum = (0) x 6;
  for my $counts (values %$replies) { $sum[$_] += $counts->[$_] for 0 .. 5 }
  return @sum;
}

# The names in a folder that end as asked, in order, less hidden ones; none for a folder that isn't there.
sub names {
  my ($dir, $ending) = @_;
  if (!opendir(my $dh, $dir)) {
    # 2 is "no such folder," and 20 is "not a folder," on both macOS and Linux.
    return if $! == 2 || $! == 20;
    die "Can't read a folder: $!\n";
  } else {
    $! = 0;
    my @all = readdir $dh;
    die "Can't read a folder: $!\n" if $!;
    closedir $dh;
    return sort grep { !/^\./ && /$ending/ } @all;
  }
}

# What a path is and when it last changed, as `stat` has it; empty for one that's gone, such as a link to nothing.
sub facts {
  my ($path) = @_;
  my @facts = stat $path;
  die "Can't look up a file: $!\n" if !@facts && $! != 2;
  return @facts;
}

sub is_folder { return facts($_[0]) && -d _ }

# Whether a path is a file changed since the start time.
sub is_recent {
  my @facts = facts($_[0]);
  return @facts && -f _ && $facts[9] >= $since_seconds;
}

# The next line of a file; undefined at its end.
sub next_line {
  my ($fh) = @_;
  $! = 0;
  my $line = <$fh>;
  die "Can't read a session file: $!\n" if !defined $line && $!;
  return $line;
}

# One request: how long Claude worked on it (its prompt to its last reply), and its tokens.
# A reply is written as several lines that repeat its usage, so each reply id counts once.
sub write_request {
  my ($r) = @_;
  return unless defined $r->{ts};
  my $ms = defined $r->{last} ? ms_between($r->{ts}, $r->{last}) : 0;
  my ($in, $cached, $sent, @split) = total($r->{usage});
  print join("\t", $r->{ts}, $r->{session}, join(',', @{ $r->{tools} }), $ms, $in, $cached, $sent, $r->{model}, @split,
    $r->{waited}), "\n";
}

# One helper agent's tokens, dated by its first reply. Like a request's, each reply id counts once.
sub write_helper {
  my ($path, $session) = @_;
  open(my $fh, '<:raw', $path) or die "Can't open a session file: $!\n";
  my ($first, $model, %replies) = (undef, '');
  while (defined(my $line = next_line($fh))) {
    next unless has($line, '"type":"assistant"') && has($line, '"isSidechain":true');
    my ($id, $name, $counts) = read_reply($line);
    next if !defined $id || $main_ids{$id};
    $first = last_time($line) unless defined $first;
    $model = $name if length $name;
    $replies{$id} = $counts;
  }
  close $fh;
  return unless defined $first;
  my ($in, $cached, $sent, @split) = total(\%replies);
  print join("\t", 'helper', $first, $session, $in, $cached, $sent, $model, @split), "\n";
}

sub read_session {
  my ($path, $session) = @_;
  open(my $fh, '<:raw', $path) or die "Can't open a session file: $!\n";
  my $fresh = sub { return { session => $session, ts => $_[0], tools => [], usage => {}, model => '', waited => 0 } };
  my $r = $fresh->(undef);
  # Questions and plans wait on the person's answer; that wait isn't Claude's work. When each was asked, by its id.
  my %asked;
  while (defined(my $line = next_line($fh))) {
    next if has($line, '"isSidechain":true');
    my $is_prompt = has($line, '"type":"user"')
      && !has($line, '"tool_result"')
      && !has($line, '"isMeta":true')
      && !has($line, '"isCompactSummary":true')
      && !has($line, '"content":"<')
      && (has($line, '"content":"') || has($line, '"type":"text"'));
    if ($is_prompt) {
      write_request($r);
      $r = $fresh->($line =~ /"timestamp":"([^"]+)"/ ? $1 : undef);
      %asked = ();
    } elsif (defined $r->{ts} && has($line, '"type":"assistant"')) {
      push @{ $r->{tools} }, $line =~ /"type":"tool_use","id":"[^"]*","name":"([^"]+)"/g;
      my $at = last_time($line);
      $r->{last} = $at if defined $at;
      if (defined $r->{last}) {
        $asked{$_} = $r->{last} for $line =~ /"type":"tool_use","id":"([^"]*)","name":"(?:AskUserQuestion|ExitPlanMode)"/g;
      }
      my ($id, $name, $counts) = read_reply($line);
      next unless defined $id;
      $r->{model} = $name if length $name;
      $r->{usage}{$id} = $counts;
      $main_ids{$id} = 1;
    } elsif (defined $r->{ts} && %asked && has($line, '"tool_result"')) {
      for my $key (keys %asked) {
        next unless has($line, qq("tool_use_id":"$key"));
        $r->{waited} += ms_between($asked{$key}, $1) if $line =~ /"uuid":"[^"]+","timestamp":"([^"]+)"/;
        delete $asked{$key};
      }
    }
  }
  close $fh;
  write_request($r);
}

die "No projects folder there.\n" unless is_folder($projects);
for my $dir (grep { is_folder($_) } map { "$projects/$_" } names($projects, qr/./)) {
  for my $name (names($dir, qr/\.jsonl$/)) {
    next unless is_recent("$dir/$name");
    my $session = substr($name, 0, -6);
    next if %only && !$only{$session};
    read_session("$dir/$name", $session);
    my $helpers = "$dir/$session/subagents";
    push @helper_files, map { ["$helpers/$_", $session] } grep { is_recent("$helpers/$_") } names($helpers, qr/\.jsonl$/);
  }
}

# Helpers go last, once every main reply id is known.
write_helper(@$_) for @helper_files;
close(STDOUT) or die "Can't print it all: $!\n";
